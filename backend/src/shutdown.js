import mongoose from 'mongoose';
import { redis } from './config/redis.js';
import { stopJobs } from './jobs/index.js';
import { flushErrors, reportError } from './services/errorTracking.js';
import { errorInfo, logger } from './utils/logger.js';

const GRACE_MS = 25 * 1000; // Render kills the process after 30 seconds

/** Finishes what is in progress before stopping, and reports crashes. */
export const handleShutdown = (server) => {
  let stopping = false;
  const stop = async (code) => {
    if (stopping) return;
    stopping = true;
    setTimeout(() => process.exit(code || 1), GRACE_MS).unref();
    try {
      if (server) {
        const closed = new Promise((resolve) => server.close(resolve)); // no new requests
        server.closeIdleConnections();
        await closed;
      }
      await stopJobs();
      await mongoose.disconnect();
      redis?.disconnect();
      await flushErrors();
    } catch (err) {
      logger.error(errorInfo(err), 'Shutdown');
    }
    process.exit(code);
  };

  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => {
      logger.info({ signal }, 'Stopping');
      stop(0);
    });
  }
  // The state after these is unknown, so stop; the host starts a fresh process.
  for (const event of ['uncaughtException', 'unhandledRejection']) {
    process.on(event, (err) => {
      logger.fatal(errorInfo(err), event);
      reportError(err, { event });
      stop(1);
    });
  }
};
