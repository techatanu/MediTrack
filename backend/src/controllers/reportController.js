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
  const report = await reports.getStoredFile(req.user, 'read', req.valid.params.id);
  if (!report) throw notFound();

  if (report.file) {
    const { url, expiresAt } = getSignedUrl(report.file);
    return res.json({ data: { url, expiresAt, mimeType: report.file.mimeType } });
  }
  if (report.fileUrl) {
    // Legacy public upload: the URL is already public, so there's nothing to sign.
    const mimeType = parseLegacyFileUrl(report.fileUrl)?.mimeType
      ?? mimeTypeForFormat(report.fileUrl.split('.').pop());
    return res.json({ data: { url: report.fileUrl, expiresAt: null, mimeType } });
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
  const report = await reports.getStoredFile(req.user, 'delete', req.valid.params.id);
  if (!report) throw notFound();

  // Delete the file first: if storage fails the report is kept, so the user can retry
  // instead of leaving an orphaned health document behind.
  const storedFile = report.file || parseLegacyFileUrl(report.fileUrl);
  if (storedFile) {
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
