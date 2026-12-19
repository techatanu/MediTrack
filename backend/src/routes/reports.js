import express from 'express';
import auth from '../middleware/auth.js';
import { fileLinkLimiter, uploadLimiter } from '../middleware/rateLimit.js';
import validate from '../middleware/validate.js';
import { uploadReportFile } from '../middleware/upload.js';
import { confirmFindings, readFindings } from '../controllers/findingsController.js';
import { findingsSchema } from '../schemas/findingsSchemas.js';
import { env } from '../config/env.js';
import { idParams, objectId } from '../schemas/common.js';
import {
  createReportSchema,
  updateReportSchema,
  listReportsQuery
} from '../schemas/reportSchemas.js';
import {
  getReports,
  getReportById,
  getReportFile,
  getReportPage,
  retryReportPage,
  createReport,
  updateReport,
  deleteReport
} from '../controllers/reportController.js';

const pageParams = idParams.extend({ fileId: objectId() });

const router = express.Router();

router.use(auth); // Apply auth middleware to all routes below

router.get('/', validate({ query: listReportsQuery }), getReports);
router.post('/', uploadLimiter, uploadReportFile, validate({ body: createReportSchema }), createReport);
router.get('/:id', validate({ params: idParams }), getReportById);
router.get('/:id/file', fileLinkLimiter, validate({ params: idParams }), getReportFile);
if (env.DATA_MODEL === 'v2') {
  router.get('/:id/files/:fileId', fileLinkLimiter, validate({ params: pageParams }), getReportPage);
  router.get('/:id/findings', validate({ params: idParams }), readFindings);
  router.put('/:id/findings', validate({ params: idParams, body: findingsSchema }), confirmFindings);
  router.post('/:id/files/:fileId/retry', uploadLimiter, validate({ params: pageParams }), retryReportPage);
}
router.put('/:id', validate({ params: idParams, body: updateReportSchema }), updateReport);
router.delete('/:id', validate({ params: idParams }), deleteReport);

export default router;
