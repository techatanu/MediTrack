import pino from 'pino';
import { env } from '../config/env.js';

// One JSON line per event. Never pass titles, file names, emails, IPs or error messages:
// this is health data, and messages can repeat what the user typed.
export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : 'info',
  base: undefined,
  timestamp: pino.stdTimeFunctions.isoTime,
});

/** What is safe to log about an error: its type and where in the code it happened. */
export const errorInfo = (err) => ({
  type: err?.name || 'Error',
  ...(err?.code && { code: err.code }),
  ...(err?.http_code && { httpCode: err.http_code }),
  ...(err?.stack && { at: err.stack.split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 5).map((l) => l.trim()) }),
});
