import { createHash } from 'node:crypto';
import * as doctors from '../repositories/doctors.js';
import * as reports from '../repositories/reports.js';
import HttpError from '../utils/httpError.js';
import definedOnly from '../utils/definedOnly.js';
import { detectFileType, mimeTypeForFormat, UNSUPPORTED_FILE_MESSAGE } from '../utils/fileType.js';
import { parseLegacyFileUrl } from '../utils/legacyFileUrl.js';
import { uploadFile, deleteFile, getSignedUrl, logStorageError } from '../services/fileStorage.js';

const notFound = () => new HttpError(404, 'Report not found');
const storageUnavailable = (action) =>
  new HttpError(502, `Could not ${action} the file. Please try again.`);

// A report may only link to a doctor owned by the same user.
const assertCanLinkDoctor = async (user, doctorId) => {
  if (!(await doctors.canLink(user, doctorId))) {
    throw new HttpError(400, 'Doctor not found');
  }
};

export const getReports = async (req, res) => {
  const { page, limit } = req.valid.query;
  const { reports: found, total } = await reports.list(req.user, req.valid.query);

  res.json({
    data: found,
    pagination: { total, page, pages: Math.ceil(total / limit), limit }
  });
};

export const getReportById = async (req, res) => {
  const report = await reports.get(req.user, req.valid.params.id);
  if (!report) throw notFound();

  res.json({ data: report });
};

// Returns a short-lived signed link to the report's file, after checking ownership.
export const getReportFile = async (req, res) => {
  const files = await reports.getStoredFiles(req.user, 'read', req.valid.params.id);
  if (!files) throw notFound();

  const [{ file, fileUrl } = {}] = files;
  if (file) {
    const { url, expiresAt } = getSignedUrl(file);
    return res.json({ data: { url, expiresAt, mimeType: file.mimeType } });
  }
  if (fileUrl) {
    // Legacy public upload: the URL is already public, so there's nothing to sign.
    const mimeType = parseLegacyFileUrl(fileUrl)?.mimeType
      ?? mimeTypeForFormat(fileUrl.split('.').pop());
    return res.json({ data: { url: fileUrl, expiresAt: null, mimeType } });
  }

  throw new HttpError(404, 'This report has no file');
};

export const createReport = async (req, res) => {
  const { title, description, category, reportDate, doctor } = req.valid.body;

  const fileType = req.file && detectFileType(req.file.buffer);
  if (req.file && !fileType) throw new HttpError(400, UNSUPPORTED_FILE_MESSAGE);

  if (doctor) await assertCanLinkDoctor(req.user, doctor);

  // Upload only after every check has passed.
  let file;
  if (req.file) {
    try {
      file = await uploadFile(req.file.buffer, fileType);
    } catch (err) {
      logStorageError('upload', err);
      throw storageUnavailable('store');
    }
  }

  let report;
  try {
    report = await reports.create(req.user, {
      title,
      description,
      file,
      sha256: req.file && createHash('sha256').update(req.file.buffer).digest('hex'),
      category,
      reportDate,
      doctor
    });
  } catch (err) {
    if (file) await deleteFile(file).catch((cleanupErr) => logStorageError('cleanup', cleanupErr));
    throw err;
  }

  res.status(201).json({ data: report });
};

export const updateReport = async (req, res) => {
  const updates = definedOnly(req.valid.body);

  if (updates.doctor) await assertCanLinkDoctor(req.user, updates.doctor);

  const report = await reports.update(req.user, req.valid.params.id, updates);
  if (!report) throw notFound();

  res.json({ data: report });
};

export const deleteReport = async (req, res) => {
  const files = await reports.getStoredFiles(req.user, 'delete', req.valid.params.id);
  if (!files) throw notFound();

  // Delete the files first: if storage fails the report is kept, so the user can retry
  // instead of leaving an orphaned health document behind. Deleting twice is harmless.
  for (const { file, fileUrl } of files) {
    const storedFile = file || parseLegacyFileUrl(fileUrl);
    if (!storedFile) continue;
    try {
      await deleteFile(storedFile);
    } catch (err) {
      logStorageError('delete', err);
      throw storageUnavailable('delete');
    }
  }

  await reports.remove(req.user, req.valid.params.id);

  res.status(204).end();
};
