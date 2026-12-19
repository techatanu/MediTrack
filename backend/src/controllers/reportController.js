import { createHash } from 'node:crypto';
import * as doctors from '../repositories/doctors.js';
import * as profiles from '../repositories/profiles.js';
import * as reports from '../repositories/reports.js';
import HttpError from '../utils/httpError.js';
import definedOnly from '../utils/definedOnly.js';
import { detectFileType, mimeTypeForFormat, UNSUPPORTED_FILE_MESSAGE } from '../utils/fileType.js';
import { parseLegacyFileUrl } from '../utils/legacyFileUrl.js';
import { uploadFile, deleteFile, getSignedUrl, logStorageError } from '../services/fileStorage.js';
import { deleteReportWithFiles } from '../services/records.js';
import { useUploads } from '../services/uploads.js';

const notFound = () => new HttpError(404, 'Report not found');
// A report may only point to a doctor and a profile of the same user.
const assertCanLink = async (user, { doctor, profile }) => {
  if (doctor && !(await doctors.canLink(user, doctor))) throw new HttpError(400, 'Doctor not found');
  if (profile && !(await profiles.get(user, 'link', profile))) {
    throw new HttpError(400, 'Profile not found');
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

// A short-lived link to a file, once ownership has been checked.
const linkTo = ({ file, fileUrl }) => {
  if (file) return { ...getSignedUrl(file), mimeType: file.mimeType };
  // Legacy public upload: the URL is already public, so there's nothing to sign.
  const mimeType =
    parseLegacyFileUrl(fileUrl)?.mimeType ?? mimeTypeForFormat(fileUrl.split('.').pop());
  return { url: fileUrl, expiresAt: null, mimeType };
};

export const getReportFile = async (req, res) => {
  const files = await reports.getStoredFiles(req.user, 'read', req.valid.params.id);
  if (!files) throw notFound();
  if (!files.length) throw new HttpError(404, 'This report has no file');
  res.json({ data: linkTo(files[0]) });
};

export const getReportPage = async (req, res) => {
  const { id, fileId } = req.valid.params;
  const page = await reports.getStoredPage(req.user, id, fileId);
  if (!page) throw new HttpError(404, 'File not found');
  res.json({ data: linkTo(page) });
};

export const createReport = async (req, res) => {
  const { uploads, ...fields } = req.valid.body;

  const fileType = req.file && detectFileType(req.file.buffer);
  if (req.file && !fileType) throw new HttpError(400, UNSUPPORTED_FILE_MESSAGE);

  await assertCanLink(req.user, fields);

  if (uploads?.length) {
    const report = await useUploads(req.user, uploads, (files) =>
      reports.create(req.user, { ...fields, files })
    );
    return res.status(201).json({ data: report });
  }

  // Upload only after every check has passed.
  let file;
  if (req.file) {
    try {
      file = await uploadFile(req.file.buffer, fileType);
    } catch (err) {
      logStorageError('upload', err);
      throw new HttpError(502, 'Could not store the file. Please try again.');
    }
  }

  let report;
  try {
    const sha256 = file && createHash('sha256').update(req.file.buffer).digest('hex');
    report = await reports.create(req.user, {
      ...fields,
      files: file ? [{ stored: file, sha256 }] : [],
    });
  } catch (err) {
    if (file) await deleteFile(file).catch((cleanupErr) => logStorageError('cleanup', cleanupErr));
    throw err;
  }

  res.status(201).json({ data: report });
};

export const updateReport = async (req, res) => {
  const updates = definedOnly(req.valid.body);

  await assertCanLink(req.user, updates);

  const report = await reports.update(req.user, req.valid.params.id, updates);
  if (!report) throw notFound();

  res.json({ data: report });
};

export const deleteReport = async (req, res) => {
  if (!(await deleteReportWithFiles(req.user, req.valid.params.id))) throw notFound();

  res.status(204).end();
};
