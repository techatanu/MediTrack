import { Redis } from 'ioredis';
import { env } from './env.js';
import { errorInfo, logger } from '../utils/logger.js';

const connect = (url, options) => {
  const redis = new Redis(url, options);
  // Without a listener a lost connection would crash the server. ioredis reconnects itself.
  redis.on('error', (err) => logger.error(errorInfo(err), 'Redis connection'));
  return redis;
};

/** For requests: gives up quickly, so a Redis problem can't hold a request up. */
export const connectRedis = (url) => connect(url, { maxRetriesPerRequest: 1 });
/** For the job worker, which waits for Redis to come back. */
export const connectRedisForWorker = (url) => connect(url, { maxRetriesPerRequest: null });

/** Shared rate-limit counters. Null without REDIS_URL: each server then counts on its own. */
export const redis = env.REDIS_URL ? connectRedis(env.REDIS_URL) : null;
