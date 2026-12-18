// DATA_MODEL=v2: a Record holds the details and its Files hold the uploads.
import mongoose from 'mongoose';
import File from '../models/File.js';
import Record from '../models/Record.js';
import Report from '../models/Report.js';
import { DOCTOR_FIELDS, listPage } from './listPage.js';
import { ownedCollection } from './owned.js';
import { ensureSelfProfile } from './profiles.js';

const records = ownedCollection(Record);
const files = ownedCollection(File);
const oldReports = ownedCollection(Report);

// The JSON clients already know: the first file's type and size, never where it is stored.
const toReport = (record, [first] = []) => {
  const { stored, legacyUrl } = first ?? {};
  return {
    ...record.toJSON(),
    ...(stored && { file: { mimeType: stored.mimeType, format: stored.format, bytes: stored.bytes } }),
    ...(legacyUrl && { fileUrl: legacyUrl }),
  };
};

// Map of record id to its files, in page order.
const filesOf = async (user, recordIds) => {
  const found = await files
    .find(user, { record: mongoose.trusted({ $in: recordIds }) })
    .sort({ record: 1, position: 1 });
  const byRecord = new Map();
  for (const file of found) {
    const id = String(file.record);
    byRecord.set(id, [...(byRecord.get(id) ?? []), file]);
  }
  return byRecord;
};

const withFiles = async (user, record) => {
  if (!record) return null;
  await record.populate('doctor', DOCTOR_FIELDS);
  return toReport(record, (await filesOf(user, [record._id])).get(String(record._id)));
};

export const list = async (user, query) => {
  const page = await listPage(records, user, query);
  const byRecord = await filesOf(user, page.reports.map((r) => r._id));
  return { ...page, reports: page.reports.map((r) => toReport(r, byRecord.get(String(r._id)))) };
};

export const get = async (user, id) => withFiles(user, await records.findById(user, 'read', id));

export const getStoredFiles = async (user, action, id) => {
  const record = await records.findById(user, action, id);
  if (!record) return null;
  const found = (await filesOf(user, [record._id])).get(String(record._id)) ?? [];
  return found.map(({ stored, legacyUrl }) => ({ file: stored, fileUrl: legacyUrl }));
};

export const create = async (user, { file, sha256, ...fields }) => {
  const profile = await ensureSelfProfile(user.id);
  const record = await records.create(user, { ...fields, profile: profile._id });
  if (file) {
    try {
      await files.create(user, { record: record._id, stored: file, sha256 });
    } catch (err) {
      await records.remove(user, record._id);
      throw err;
    }
  }
  return withFiles(user, record);
};

export const update = async (user, id, fields) =>
  withFiles(user, await records.update(user, id, fields));

/** @returns {Promise<boolean>} false if there was nothing this user may delete */
export const remove = async (user, id) => {
  if (!(await records.findById(user, 'delete', id))) return false;
  // The report it was copied from goes first: it holds the same health data, and would be
  // copied again at the next start. The record goes last, so a failure can be retried.
  await oldReports.remove(user, id);
  await files.removeMany(user, { record: id });
  return records.remove(user, id);
};

export const unlinkDoctor = (user, doctorId) =>
  records.updateMany(user, { doctor: doctorId }, { $unset: { doctor: 1 } });
