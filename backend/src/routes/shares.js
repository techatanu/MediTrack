import express from 'express';
import auth from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import * as share from '../controllers/shareController.js';
import { idParams } from '../schemas/common.js';
import { createShareSchema } from '../schemas/shareSchemas.js';

// The owner's side: /api/shares
const router = express.Router();

router.use(auth);
router.get('/', share.listShares);
router.post('/', validate({ body: createShareSchema }), share.createShare);
router.delete('/:id', validate({ params: idParams }), share.revokeShare);

export default router;
