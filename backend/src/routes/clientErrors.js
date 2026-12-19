import express from 'express';
import { z } from 'zod';
import { clientErrorLimiter } from '../middleware/rateLimit.js';
import validate from '../middleware/validate.js';
import { logger } from '../utils/logger.js';
import { reportError } from '../services/errorTracking.js';

const schema = z.object({
  name: z.string().max(60).regex(/^[\w$. ]+$/),
  stack: z.array(z.string().max(200)).max(10).default([]),
  page: z.string().max(100).default(''),
});

// Crashes in the app on someone's phone. The app sends no message and no ids.
const router = express.Router();
router.post('/', clientErrorLimiter, validate({ body: schema }), (req, res) => {
  const { name, stack, page } = req.valid.body;
  logger.error({ requestId: req.id, name, stack, page }, 'Error in the app');
  const err = Object.assign(new Error(), { name: `App ${name}`, stack: [`${name}:`, ...stack.map((l) => `    ${l}`)].join('\n') });
  reportError(err, { from: 'app', page });
  res.status(204).end();
});

export default router;
