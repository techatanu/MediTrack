import { Queue, Worker } from 'bullmq';
import { connectRedis, connectRedisForWorker } from '../config/redis.js';
import { errorInfo, logger } from '../utils/logger.js';

const ATTEMPTS = 3;
const KEEP_FAILED_SECONDS = 7 * 24 * 60 * 60;

/**
 * A job queue: on Redis if there is one, so jobs survive restarts and can run on another
 * server, or in memory. Either way the database is what knows which work is left
 * (jobs/index.js checks it regularly), so a lost job is found again.
 *
 * start(handlers): { name: { run(id), giveUp?(id), everyMs? } }. A job that throws is tried
 * three times, waiting longer each time; then giveUp is called. everyMs makes it repeat.
 * add(name, id): runs it once. Does nothing if the same job is already waiting.
 */
export const createQueue = ({ redisUrl, ...options }) =>
  redisUrl ? redisQueue(redisUrl, options) : memoryQueue(options);

const logFailure = (name, attempt, err) =>
  logger.error({ job: name, attempt, ...errorInfo(err) }, 'Job failed');

const memoryQueue = ({ retryDelayMs = 60_000 }) => {
  const waiting = new Map();
  const timers = new Set();
  let handlers = null;
  let working = null;

  const later = (ms, fn) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timer.unref();
    timers.add(timer);
  };
  const runOne = async ({ name, id, attempt }) => {
    const { run, giveUp } = handlers[name];
    try {
      await run(id);
    } catch (err) {
      logFailure(name, attempt, err);
      if (attempt < ATTEMPTS) later(retryDelayMs * 2 ** (attempt - 1), () => put(name, id, attempt + 1));
      else await giveUp?.(id);
    }
  };
  // One at a time, so reading large files can't use up a small server's memory.
  const work = async () => {
    while (handlers && waiting.size) {
      const [[key, job]] = waiting;
      waiting.delete(key);
      await runOne(job).catch((err) => logFailure(job.name, job.attempt, err));
    }
    working = null;
  };
  const put = (name, id, attempt = 1) => {
    if (!handlers) return;
    const key = `${name}-${id}`;
    if (!waiting.has(key)) waiting.set(key, { name, id, attempt });
    working ??= work();
  };

  return {
    add: async (name, id) => put(name, id),
    start: async (given) => {
      handlers = given;
      for (const [name, { everyMs }] of Object.entries(given)) {
        if (!everyMs) continue;
        const repeat = () => {
          put(name);
          later(everyMs, repeat);
        };
        repeat();
      }
    },
    stop: async () => {
      const current = working;
      handlers &&= { ...handlers }; // the job in progress keeps its handler
      waiting.clear();
      timers.forEach(clearTimeout);
      timers.clear();
      await current;
      handlers = null;
      timers.forEach(clearTimeout);
    },
  };
};

const redisQueue = (url, { name: queueName = 'meditrack', retryDelayMs = 60_000 }) => {
  const connection = connectRedis(url);
  const queue = new Queue(queueName, {
    connection,
    defaultJobOptions: {
      attempts: ATTEMPTS,
      backoff: { type: 'exponential', delay: retryDelayMs },
      removeOnComplete: true,
      removeOnFail: { age: KEEP_FAILED_SECONDS }, // kept to look into
    },
  });
  queue.on('error', () => {}); // logged by the connection
  let worker;
  let workerConnection;
  let stopping;

  return {
    add: async (name, id) => {
      const jobId = `${name}-${id}`;
      const old = await queue.getJob(jobId);
      if (old && (await old.isFailed())) await old.remove(); // or the new one would be ignored
      await queue.add(name, { id }, { jobId });
    },
    start: async (handlers) => {
      workerConnection = connectRedisForWorker(url);
      worker = new Worker(queueName, (job) => handlers[job.name].run(job.data.id), {
        connection: workerConnection,
        concurrency: 1,
      });
      worker.on('error', () => {});
      worker.on('failed', (job, err) => {
        logFailure(job?.name, job?.attemptsMade, err);
        if (job && job.attemptsMade >= ATTEMPTS) {
          handlers[job.name].giveUp?.(job.data.id)?.catch?.((e) => logFailure(job.name, 'giving up', e));
        }
      });
      for (const [name, { everyMs }] of Object.entries(handlers)) {
        if (everyMs) await queue.upsertJobScheduler(name, { every: everyMs }, { name, data: {} });
      }
    },
    stop: () => {
      stopping ??= (async () => {
        await worker?.close(); // waits for the job in progress
        await queue.close();
        workerConnection?.disconnect();
        connection.disconnect();
      })();
      return stopping;
    },
  };
};
