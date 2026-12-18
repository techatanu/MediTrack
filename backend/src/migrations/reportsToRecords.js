// Copies each Report to a Record, plus a File if it has one, in the account holder's
// "self" profile. Reports are never changed, and ones already copied are skipped, so it is
// safe to run again. Ids are kept: a record has the id of its report, so links still work.
//
// Documents are copied as stored, without model validation or defaults, and then read back
// and compared. Output is counts, ids and field names only, never report contents.
import mongoose from 'mongoose';
import Doctor from '../models/Doctor.js';
import File from '../models/File.js';
import Profile from '../models/Profile.js';
import Record from '../models/Record.js';
import Report from '../models/Report.js';
import User from '../models/User.js';
import { ensureSelfProfile } from '../repositories/profiles.js';

const SAME_FIELDS = ['user', 'title', 'description', 'category', 'reportDate', 'createdAt'];
const KNOWN_FIELDS = new Set([...SAME_FIELDS, '_id', '__v', 'doctor', 'file', 'fileUrl']);

const raw = (Model) => Model.collection;
const hasFile = (report) => Boolean(report.file || report.fileUrl);
const same = (a, b) => {
  const text = (value) => mongoose.mongo.BSON.EJSON.stringify({ value: value ?? null });
  return text(a) === text(b);
};

const uncopiedReports = () =>
  raw(Report).aggregate([
    { $lookup: { from: raw(Record).collectionName, localField: '_id', foreignField: '_id', pipeline: [{ $project: { _id: 1 } }], as: 'copy' } },
    { $match: { copy: { $size: 0 } } },
    { $project: { copy: 0 } },
    { $lookup: { from: raw(User).collectionName, localField: 'user', foreignField: '_id', pipeline: [{ $project: { _id: 1 } }], as: 'owner' } },
    { $lookup: { from: raw(Doctor).collectionName, localField: 'doctor', foreignField: '_id', pipeline: [{ $project: { user: 1 } }], as: 'doctors' } },
  ]);

// Another server may be copying the same report; the one that got there first wins.
const insertOnce = async (Model, doc) => {
  try {
    await raw(Model).insertOne(doc);
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
};

const copy = async (report, doctor) => {
  const profile = await ensureSelfProfile(report.user);
  if (hasFile(report)) {
    await insertOnce(File, {
      _id: report._id,
      user: report.user,
      record: report._id,
      position: 0,
      ...(report.file && { stored: report.file }),
      ...(report.fileUrl && { legacyUrl: report.fileUrl }),
      status: 'ready',
      ...(report.createdAt && { createdAt: report.createdAt }),
    });
  }
  // The record goes last: its presence means the report is fully copied.
  const fields = SAME_FIELDS.filter((f) => f in report).map((f) => [f, report[f]]);
  await insertOnce(Record, {
    _id: report._id,
    profile: profile._id,
    ...Object.fromEntries(fields),
    ...(doctor && { doctor }),
  });
};

// Field names that differ between a report and its stored copy.
const differences = async (report, doctor) => {
  const record = (await raw(Record).findOne({ _id: report._id })) ?? {};
  const files = await raw(File).find({ record: report._id }).toArray();
  const [file = {}] = files;
  const checks = [
    ...SAME_FIELDS.map((f) => [f, report[f], record[f]]),
    ['doctor', doctor, record.doctor],
    ['file', report.file, file.stored],
    ['fileUrl', report.fileUrl || null, file.legacyUrl],
    ['number of files', hasFile(report) ? 1 : 0, files.length],
  ];
  return checks.filter(([, before, after]) => !same(before, after)).map(([name]) => name);
};

export const copyReportsToRecords = async ({ apply = false } = {}) => {
  if (apply) {
    // Check everything before writing anything: all reports are copied, or none.
    const check = await copyReportsToRecords();
    if (check.problems.length) return check;
  }

  const result = {
    reports: await raw(Report).countDocuments(),
    toCopy: 0,
    copied: 0,
    files: 0,
    droppedDoctors: [], // the doctor was deleted earlier; the report itself is copied
    orphans: [], // the account is gone, so nobody could open these
    problems: [], // anything here means data would be lost
  };

  if (apply) {
    await Promise.all([Profile.init(), Record.init(), File.init()]); // indexes first
    for await (const { _id } of raw(User).find({}, { projection: { _id: 1 } })) {
      await ensureSelfProfile(_id);
    }
  }

  for await (const { owner, doctors, ...report } of uncopiedReports()) {
    const id = String(report._id);
    if (!owner.length) {
      result.orphans.push(id);
      continue;
    }
    result.toCopy += 1;

    const unknown = Object.keys(report).filter((field) => !KNOWN_FIELDS.has(field));
    if (unknown.length) {
      result.problems.push(...unknown.map((field) => `report ${id}: unknown field "${field}"`));
      continue;
    }

    const doctor = doctors.find((d) => String(d.user) === String(report.user))?._id;
    if (report.doctor && !doctor) result.droppedDoctors.push(id);
    if (hasFile(report)) result.files += 1;
    if (!apply) continue;

    await copy(report, doctor);
    const wrong = await differences(report, doctor);
    if (wrong.length) result.problems.push(`report ${id}: copy differs in ${wrong.join(', ')}`);
    else result.copied += 1;
  }

  return result;
};

/** Plain-text summary for logs. */
export const describeResult = (result) =>
  [
    `Reports: ${result.reports}. To copy: ${result.toCopy}, with ${result.files} files. Copied and checked: ${result.copied}.`,
    result.droppedDoctors.length &&
      `Linked to a doctor that no longer exists (link dropped): ${result.droppedDoctors.join(', ')}`,
    result.orphans.length && `Owner no longer exists (left alone): ${result.orphans.join(', ')}`,
    result.problems.length && `PROBLEMS:\n  ${result.problems.join('\n  ')}`,
  ]
    .filter(Boolean)
    .join('\n');
