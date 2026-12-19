// Runs only the background jobs, for when the API has RUN_JOBS=false. Needs REDIS_URL.
import connectDB from './config/db.js';
import { env } from './config/env.js';
import { startJobs } from './jobs/index.js';
import { handleShutdown } from './shutdown.js';
import { logger } from './utils/logger.js';

if (!env.REDIS_URL || env.DATA_MODEL !== 'v2') {
  console.error('The worker needs REDIS_URL and DATA_MODEL=v2.');
  process.exit(1);
}
await connectDB();
handleShutdown();
await startJobs();
logger.info('Worker started');
