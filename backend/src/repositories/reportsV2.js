// DATA_MODEL=v2: a Record holds the details and its Files hold the uploads.
import mongoose from 'mongoose';
import File from '../models/File.js';
import PageText from '../models/PageText.js';
import Record from '../models/Record.js';
import Report from '../models/Report.js';
import { parseLegacyFileUrl } from '../utils/legacyFileUrl.js';
import { DOCTOR_FIELDS, idIn, listPage, titleMap } from './listPage.js';
import { ownedCollection } from './owned.js';
import { ensureSelfProfile } from './profiles.js';

const records = ownedCollection(Record);
const files = ownedCollection(File);
const pageTexts = ownedCollection(PageText);
const oldReports = ownedCollection(Report);

// Type and size only, never where the file is stored.
const describeFile = ({ mimeType, format, bytes }) => ({ mimeType, format, bytes });

// `file` and `fileUrl` describe the first page, as in v1; `files` lists every page.
const toReport = (record, pages = []) => {
  const { stored, legacyUrl } = pages[0] ?? {};
  const details = record.toJSON();
  delete details.reminderSentFor;
  // Has its own endpoints; here only whether something is waiting to be checked.
  const needsReview = details.reading?.status === 'needs-review';
  delete details.reading;
  delete details.labs;
  delete details.medicines;
  return {
    ...details,
    needsReview,
    ...(stored && { file: describeFile(stored) }),
    ...(legacyUrl && { fileUrl: legacyUrl }),
    files: pages.map((page) => ({
      id: String(page._id),
      ...describeFile(page.stored ?? parseLegacyFileUrl(page.legacyUrl) ?? {}),
      status: page.status,
      ...(page.problem && { problem: page.problem }),
      ...(page.pageCount && { pageCount: page.pageCount }),
    })),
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
  const page = await listPage(records, user, query, (filter) =>
    pageTexts.find(user, filter).distinct('record')
  );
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

export const titlesOf = async (user, ids) => titleMap(await records.find(user, idIn(ids)).select('title'));

/** Everything a share link shows, newest first. `viewer` is { id, share }; see policies/access.js. */
export const listShared = async (viewer) => {
  const found = await records.find(viewer).populate('doctor', DOCTOR_FIELDS).sort({ reportDate: -1, _id: -1 });
  const byRecord = await filesOf(viewer, found.map((r) => r._id));
  return found.map((r) => toReport(r, byRecord.get(String(r._id))));
};

export const getStoredPage = async (user, id, fileId) => {
  const page = await files.findOne(user, { _id: fileId, record: id });
  return page && { file: page.stored, fileUrl: page.legacyUrl };
};

/** What was read from a record's files, and what the user confirmed. Null if not found. */
export const getFindings = async (user, id) => {
  const record = await records.findById(user, 'read', id);
  if (!record) return null;
  const { labs = [], medicines = [], reading } = record.toObject();
  return { status: reading?.status ?? null, found: reading?.found ?? null, labs, medicines };
};

/** Saves what the user checked. @returns the updated record, or null if not found */
export const saveFindings = (user, id, { labs, medicines }) =>
  // The unchecked reading is thrown away: it has served its purpose, and may be wrong.
  records.update(user, id, { labs, medicines, reading: { status: 'reviewed' } });

/** Confirmed findings of one profile, newest record first. */
export const confirmedFindings = (user, profile) =>
  records
    .find(user, {
      profile,
      $or: [
        { 'labs.0': mongoose.trusted({ $exists: true }) },
        { 'medicines.0': mongoose.trusted({ $exists: true }) },
      ],
    })
    .sort({ reportDate: -1, _id: -1 })
    .select('title category reportDate labs medicines')
    .lean();

/** Puts a file that couldn't be read back in line. @returns {Promise<boolean>} false if not found */
export const retryFile = async (user, id, fileId) =>
  (
    await files.updateMany(
      user,
      { _id: fileId, record: id, status: 'failed' },
      { $set: { status: 'processing' }, $unset: { problem: 1, readAt: 1 } }
    )
  ).matchedCount === 1;

/** `files`: [{ stored, sha256 }] in page order. */
export const create = async (user, { files: pages = [], profile, ...fields }) => {
  const record = await records.create(user, {
    ...fields,
    profile: profile ?? (await ensureSelfProfile(user.id))._id,
  });
  if (pages.length) {
    try {
      await files.createMany(
        user,
        pages.map((page, position) => ({
          ...page,
          position,
          record: record._id,
          // Its text is read in the background; see jobs/readFile.js.
          status: page.stored.mimeType === 'application/pdf' ? 'processing' : 'ready',
        }))
      );
    } catch (err) {
      await files.removeMany(user, { record: record._id });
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
  await pageTexts.removeMany(user, { record: id }); // after the files; see jobs/readFile.js
  return records.remove(user, id);
};

/** Ids of every record of one profile. */
export const idsOfProfile = async (user, profileId) =>
  (await records.find(user, { profile: profileId }).select('_id').lean()).map((r) => r._id);

/** A record that already has exactly this file, or null. */
export const findByHash = async (user, sha256) => {
  const file = await files.findOne(user, { sha256 });
  const record = file && (await records.findById(user, 'read', file.record));
  return record && { id: String(record._id), title: record.title };
};

export const unlinkDoctor = (user, doctorId) =>
  records.updateMany(user, { doctor: doctorId }, { $unset: { doctor: 1 } });
