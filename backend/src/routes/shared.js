import express from 'express';
import { sharedLimiter } from '../middleware/rateLimit.js';
import validate from '../middleware/validate.js';
import * as share from '../controllers/shareController.js';
import { openSharedFileSchema, openSharedSchema } from '../schemas/shareSchemas.js';

// The visitor's side: /api/shared. No account needed, only the link.
const router = express.Router();

router.use(sharedLimiter);
router.post('/', validate({ body: openSharedSchema }), share.openShared);
router.post('/file', validate({ body: openSharedFileSchema }), share.openSharedFile);

export default router;
