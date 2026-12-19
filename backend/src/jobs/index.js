import { env } from '../config/env.js';
import { isEmailConfigured } from '../services/emailProvider.js';
import { removeStaleUploads } from '../services/uploads.js';
import { errorInfo, logger } from '../utils/logger.js';
import { createQueue } from './queue.js';
import { giveUpOnFile, readFile, unreadFiles } from './readFile.js';
import { sendReminders } from './reminders.js';

const MINUTE_MS = 60 * 1000;
const queue = createQueue({ redisUrl: env.REDIS_URL });

/** Starts reading files now. If this fails, the regular check below finds them. */
export const readSoon = async (fileIds) => {
  try {
    for (const id of fileIds) await queue.add('readFile', id);
  } catch (err) {
    logger.error(errorInfo(err), 'Could not add a job');
  }
};

export const startJobs = () =>
  queue.start({
    readFile: { run: readFile, giveUp: giveUpOnFile },
    tidyUp: {
      everyMs: 10 * MINUTE_MS,
      run: async () => {
        await removeStaleUploads();
        await readSoon(await unreadFiles());
      },
    },
    ...(isEmailConfigured && { reminders: { everyMs: 30 * MINUTE_MS, run: () => sendReminders() } }),
  });

export const stopJobs = () => queue.stop();
