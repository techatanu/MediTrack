import express from 'express';
import auth from '../middleware/auth.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import validate from '../middleware/validate.js';
import { createUploads } from '../controllers/uploadController.js';
import { startUploadsSchema } from '../schemas/uploadSchemas.js';

const router = express.Router();

router.use(auth);
router.post('/', uploadLimiter, validate({ body: startUploadsSchema }), createUploads);

export default router;
