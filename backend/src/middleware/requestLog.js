import { randomUUID } from 'node:crypto';
import { logger } from '../utils/logger.js';

// The shape of the address only: no ids, tokens or search words.
export const safePath = (path) =>
  path
    .split('/')
    .map((part) => (/^[a-f\d]{24}$/i.test(part) || part.length > 30 ? ':id' : part))
    .join('/')
    .slice(0, 120);

const requestLog = (req, res, next) => {
  const started = performance.now();
  const path = safePath(req.path);
  req.id = randomUUID();
  res.set('X-Request-Id', req.id);
  res.on('finish', () => {
    if (path === '/api/health') return; // the uptime check would drown out everything else
    logger.info(
      {
        requestId: req.id,
        method: req.method,
        path,
        status: res.statusCode,
        ms: Math.round(performance.now() - started),
      },
      'request'
    );
  });
  next();
};

export default requestLog;
