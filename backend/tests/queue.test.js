import { setTimeout as wait } from 'node:timers/promises';
import { jest } from '@jest/globals';
import { createQueue } from '../src/jobs/queue.js';

const until = async (check) => {
  for (let i = 0; i < 200 && !(await check()); i += 1) await wait(25);
  expect(await check()).toBeTruthy();
};

// The same behaviour in memory, and on a real Redis where there is one (CI).
describe.each([
  ['in memory', undefined],
  ...(process.env.TEST_REDIS_URL ? [['on Redis', process.env.TEST_REDIS_URL]] : []),
])('job queue %s', (_, redisUrl) => {
  let queue;
  const start = async (handlers, options) => {
    queue = createQueue({ redisUrl, name: `test-${Date.now()}-${Math.random()}`.replace('.', ''), retryDelayMs: 20, ...options });
    await queue.start(handlers);
  };
  afterEach(() => queue.stop());

  test('runs a job with its data', async () => {
    const run = jest.fn();
    await start({ read: { run } });
    await queue.add('read', 'file-1');
    await until(() => run.mock.calls.length);
    expect(run).toHaveBeenCalledWith('file-1');
  });

  test('tries three times, then reports it as failed', async () => {
    const run = jest.fn().mockRejectedValue(new Error('down'));
    const giveUp = jest.fn();
    await start({ read: { run, giveUp } });
    await queue.add('read', 'file-1');
    await until(() => giveUp.mock.calls.length);
    expect(run).toHaveBeenCalledTimes(3);
    expect(giveUp).toHaveBeenCalledTimes(1);
    expect(giveUp).toHaveBeenCalledWith('file-1');

    // A failed job can be added again.
    run.mockResolvedValue();
    await queue.add('read', 'file-1');
    await until(() => run.mock.calls.length === 4);
  });

  test('a job already waiting is not added twice', async () => {
    let release;
    const run = jest.fn(() => new Promise((resolve) => { release = resolve; }));
    await start({ read: { run } });
    await queue.add('read', 'busy');
    await until(() => release);
    await queue.add('read', 'next');
    await queue.add('read', 'next');
    release();
    await until(() => run.mock.calls.length === 2);
    release();
    await wait(150);
    expect(run).toHaveBeenCalledTimes(2);
  });

  test('stopping waits for the job in progress', async () => {
    let finished = false;
    const run = async () => { await wait(150); finished = true; };
    await start({ read: { run } });
    await queue.add('read', 'x');
    await wait(60);
    await queue.stop();
    expect(finished).toBe(true);
  });

  test('repeats scheduled jobs', async () => {
    const run = jest.fn();
    await start({ sweep: { run, everyMs: 60 } });
    await until(() => run.mock.calls.length >= 3);
  });
});
