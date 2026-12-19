import express from 'express';
import auth from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { healthSummary } from '../controllers/findingsController.js';
import { summaryQuery } from '../schemas/findingsSchemas.js';

const router = express.Router();

router.use(auth);
router.get('/', validate({ query: summaryQuery }), healthSummary);

export default router;
