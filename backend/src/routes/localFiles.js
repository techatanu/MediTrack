// Stands in for Cloudinary's upload and download URLs when STORAGE_DIR is set.
import express from 'express';
import multer from 'multer';
import { MAX_FILE_BYTES } from '../constants/records.js';
import { openFile, readLink, save } from '../services/localStorage.js';
import HttpError from '../utils/httpError.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES } });

const checkLink = (purpose) => (req, res, next) => {
  try {
    req.fileLink = readLink(purpose, req.params.token);
  } catch {
    throw new HttpError(403, 'This link is not valid');
  }
  next();
};

router.post('/:token', checkLink('write'), upload.single('file'), async (req, res) => {
  await save(req.fileLink.publicId, req.file.buffer);
  res.json({});
});

router.get('/:token', checkLink('read'), async (req, res) => {
  const stream = await openFile(req.fileLink);
  if (!stream) throw new HttpError(404, 'File not found');
  res.set('Content-Type', req.fileLink.mimeType);
  // The app previews files from another port in development.
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.removeHeader('Content-Security-Policy');
  res.removeHeader('X-Frame-Options');
  stream.pipe(res);
});

export default router;
