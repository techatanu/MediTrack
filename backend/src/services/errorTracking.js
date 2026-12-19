import * as Sentry from '@sentry/node';
import { env } from '../config/env.js';

/**
 * Builds a new event from the few fields we allow, so anything Sentry adds in a later version
 * is left out too. Messages go as well: they can repeat what the user typed.
 */
export const scrubEvent = (event) => ({
  event_id: event.event_id,
  timestamp: event.timestamp,
  platform: event.platform,
  level: event.level,
  environment: event.environment,
  release: event.release,
  tags: event.tags,
  exception: {
    values: (event.exception?.values ?? []).map(({ type, stacktrace }) => ({
      type,
      stacktrace: {
        frames: (stacktrace?.frames ?? []).map((frame) => ({
          filename: frame.filename,
          function: frame.function,
          lineno: frame.lineno,
          colno: frame.colno,
          in_app: frame.in_app,
        })),
      },
    })),
  },
});

if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    release: process.env.RENDER_GIT_COMMIT,
    defaultIntegrations: false, // no request data, console output or breadcrumbs
    beforeSend: scrubEvent,
  });
}

/** @param {Record<string, string>} tags short fixed words only, such as a request id */
export const reportError = (err, tags) => {
  if (env.SENTRY_DSN) Sentry.captureException(err, { tags });
};
export const flushErrors = () => (env.SENTRY_DSN ? Sentry.flush(2000) : undefined);
