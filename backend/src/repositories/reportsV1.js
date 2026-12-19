// DATA_MODEL=v1: one Report document holds the details and at most one file.
import File from '../models/File.js';
import PageText from '../models/PageText.js';
import Record from '../models/Record.js';
import Report from '../models/Report.js';
import { ownedCollection } from './owned.js';
import { DOCTOR_FIELDS, idIn, listPage, titleMap } from './listPage.js';

const reports = ownedCollection(Report);
const copiedRecords = ownedCollection(Record);
const copiedFiles = ownedCollection(File);
const copiedTexts = ownedCollection(PageText);

export const list = (user, query) => listPage(reports, user, query);

export const get = async (user, id) =>
  (await reports.findById(user, 'read', id))?.populate('doctor', DOCTOR_FIELDS) ?? null;

export const getStoredFiles = async (user, action, id) => {
  const report = await reports.findById(user, action, id);
  if (!report) return null;
  const { file, fileUrl } = report;
  return file || fileUrl ? [{ file, fileUrl }] : [];
};

export const titlesOf = async (user, ids) => titleMap(await reports.find(user, idIn(ids)).select('title'));

export const create = async (user, { files = [], ...fields }) =>
  (await reports.create(user, { ...fields, file: files[0]?.stored })).populate('doctor', DOCTOR_FIELDS);

// If v2 ever started, it copied the reports. A copy that no longer matches is discarded, so
// the next v2 start copies the report again, and never brings back one that was deleted.
const discardCopy = async (user, id) => {
  await copiedFiles.removeMany(user, { record: id });
  await copiedTexts.removeMany(user, { record: id });
  await copiedRecords.remove(user, id);
};

export const update = async (user, id, fields) => {
  await discardCopy(user, id);
  return reports.update(user, id, fields).populate('doctor', DOCTOR_FIELDS);
};

export const remove = async (user, id) => {
  await discardCopy(user, id);
  return reports.remove(user, id);
};

export const unlinkDoctor = async (user, doctorId) => {
  const change = [{ doctor: doctorId }, { $unset: { doctor: 1 } }];
  await copiedRecords.updateMany(user, ...change);
  await reports.updateMany(user, ...change);
};
