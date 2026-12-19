// Taking your data out, and deleting all of it.
import { Readable } from 'node:stream';
import mongoose from 'mongoose';
import { ZipFile } from 'yazl';
import { env } from '../config/env.js';
import Doctor from '../models/Doctor.js';
import File from '../models/File.js';
import Record from '../models/Record.js';
import Report from '../models/Report.js';
import Upload from '../models/Upload.js';
import User from '../models/User.js';
import * as profiles from '../repositories/profiles.js';
import { parseLegacyFileUrl } from '../utils/legacyFileUrl.js';
import * as storage from './fileStorage.js';
import { clearAttempts } from './loginThrottle.js';

const isV2 = env.DATA_MODEL === 'v2';
const owned = (user) => ({ user: user.id });

// Every stored file of a user, in either data model, with the record it belongs to.
const allFiles = async (user) => {
  const [files, reports] = await Promise.all([
    File.find(owned(user)).sort({ record: 1, position: 1 }).lean(),
    Report.find(owned(user)).lean(),
  ]);
  const found = new Map();
  const add = (record, stored, legacyUrl) => {
    const file = stored ?? parseLegacyFileUrl(legacyUrl);
    // A report and the record copied from it point at the same file.
    if (file) found.set(file.publicId, { record: String(record), file });
  };
  reports.forEach((r) => add(r._id, r.file, r.fileUrl));
  files.forEach((f) => add(f.record, f.stored, f.legacyUrl));
  return [...found.values()];
};

// Quotes a value for CSV. A leading = + - or @ would run as a formula in a spreadsheet.
const cell = (value) => {
  const text = String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&");
  return `"${text.replaceAll('"', '""')}"`;
};
const day = (date) => (date ? new Date(date).toISOString().slice(0, 10) : '');

/** A ZIP stream with every file, an index to open in a spreadsheet, and all data as JSON. */
export const exportAccount = async (user) => {
  const [account, records, doctors, files, people] = await Promise.all([
    User.findById(user.id),
    (isV2 ? Record : Report).find(owned(user)).sort({ reportDate: -1 }).lean(),
    Doctor.find(owned(user)).lean(),
    allFiles(user),
    isV2 ? profiles.list(user) : [],
  ]);
  const zip = new ZipFile();
  const nameOf = new Map(people.map((p) => [String(p._id), p.name]));
  const doctorOf = new Map(doctors.map((d) => [String(d._id), d.name]));

  const index = records.map((record, i) => {
    const own = files.filter((f) => f.record === String(record._id));
    // Numbered, so names are unique and safe on every system whatever the title contains.
    const title = record.title.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 60) || 'record';
    const folder = `files/${String(i + 1).padStart(4, '0')} ${title}`;
    return {
      title: record.title,
      type: record.category,
      date: day(record.reportDate),
      person: nameOf.get(String(record.profile)) ?? '',
      doctor: doctorOf.get(String(record.doctor)) ?? '',
      tags: record.tags ?? [],
      notes: record.description ?? '',
      followUp: day(record.followUpDate),
      labs: record.labs ?? [],
      medicines: record.medicines ?? [],
      files: own.map(({ file }, n) => {
        const path = `${folder}/${n + 1}.${file.format ?? 'bin'}`;
        // Opened only when its turn comes, so one file at a time is in memory.
        zip.addReadStreamLazy(path, { compress: false }, (done) => {
          storage.openFile(file).then(
            // One lost file shouldn't stop someone from getting all the others.
            (stream) => done(null, stream ?? Readable.from(['This file was missing from storage.'])),
            done
          );
        });
        return path;
      }),
    };
  });

  const columns = ['title', 'type', 'date', 'person', 'doctor', 'tags', 'notes', 'followUp', 'files'];
  const rows = index.map((r) => columns.map((c) => cell(Array.isArray(r[c]) ? r[c].join('; ') : r[c])).join(','));
  const data = {
    exportedAt: new Date().toISOString(),
    account: account.toProfile(),
    people: people,
    doctors: doctors.map(({ name, specialization, hospital, phone }) => ({ name, specialization, hospital, phone })),
    records: index,
  };
  // The byte-order mark makes Excel read names in Hindi and other scripts correctly.
  zip.addBuffer(Buffer.from(`\uFEFF${columns.join(',')}\n${rows.join('\n')}\n`), 'records.csv');
  zip.addBuffer(Buffer.from(JSON.stringify(data, null, 2)), 'data.json');
  zip.end();
  return zip;
};

/**
 * Deletes a user's files, then every document that belongs to them, then the account.
 * Stops if a file can't be deleted: the account is still there, so they can try again.
 */
export const deleteAccount = async (user) => {
  // Signs out everywhere first, so nothing new can be added meanwhile.
  const account = await User.findByIdAndUpdate(user.id, { $inc: { tokenVersion: 1 } });
  const uploads = await Upload.find(owned(user));
  for (const { file } of await allFiles(user)) await storage.deleteFile(file);
  for (const { publicId } of uploads) await storage.deleteFile(storage.describeUpload(publicId, {}));

  // Every model with an owner, so data added to the app later is included without a change here.
  for (const Model of Object.values(mongoose.models)) {
    if (Model.schema.path('user')) await Model.deleteMany(owned(user));
  }
  await clearAttempts(account.email);
  await account.deleteOne();
  return account;
};
