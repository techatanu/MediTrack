import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { MAX_FILE_BYTES } from '../constants/records.js';
import File from '../models/File.js';
import Upload from '../models/Upload.js';
import { findByHash } from '../repositories/reportsV2.js';
import { detectFileType, formatForMimeType, UNSUPPORTED_FILE_MESSAGE } from '../utils/fileType.js';
import HttpError from '../utils/httpError.js';
import * as storage from './fileStorage.js';
import { isClean, isScanConfigured } from './malwareScan.js';
import { assertRoomFor } from './quota.js';

const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const trusted = mongoose.trusted;

/** Permission for a browser to send files straight to storage. */
export const startUploads = async (user, files) => {
  await assertRoomFor(user.id, files.reduce((total, file) => total + file.bytes, 0));
  return Promise.all(
    files.map(async ({ mimeType, bytes, sha256 }) => {
      const publicId = storage.newPublicId();
      const upload = await Upload.create({ user: user.id, publicId, bytes, format: formatForMimeType(mimeType) });
      return {
        id: String(upload._id),
        ...storage.createUploadTarget(publicId),
        duplicateOf: (sha256 && (await findByHash(user, sha256))) || null,
      };
    })
  );
};

// Reads a file once, without holding it in memory, to learn what it really is.
const inspect = async (stream) => {
  const hash = createHash('sha256');
  let head = Buffer.alloc(0);
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.length;
    if (bytes > MAX_FILE_BYTES) break; // also closes the stream
    if (head.length < 16) head = Buffer.concat([head, chunk]).subarray(0, 16);
    hash.update(chunk);
  }
  return { bytes, sha256: hash.digest('hex'), type: detectFileType(head) };
};

const forget = async (upload) => {
  await storage.deleteFile(storage.describeUpload(upload.publicId, {}));
  await upload.deleteOne();
};

/** Refuses a file with a known virus. Does nothing if no scanner is set up. */
export const assertClean = async (stream) => {
  if (!isScanConfigured) return;
  let clean;
  try {
    clean = await isClean(stream);
  } catch (err) {
    storage.logStorageError('virus scan', err);
    throw new HttpError(502, 'Could not check the file for viruses. Please try again.');
  }
  if (!clean) throw new HttpError(422, 'This file contains a virus, so it was not saved');
};

const toPage = async (upload) => {
  // The format only matters for building a download link; the real one is detected below.
  const open = async () => {
    try {
      return await storage.openFile(storage.describeUpload(upload.publicId, { format: upload.format }));
    } catch (err) {
      storage.logStorageError('check', err);
      throw new HttpError(502, 'Could not check the file. Please try again.');
    }
  };
  const stream = await open();
  if (!stream) throw new HttpError(400, 'A file did not finish uploading. Please try it again.');

  const { bytes, sha256, type } = await inspect(stream);
  const refuse = async (error) => {
    await forget(upload).catch((err) => storage.logStorageError('cleanup', err));
    throw error;
  };
  if (!type) await refuse(new HttpError(400, UNSUPPORTED_FILE_MESSAGE));
  if (bytes > MAX_FILE_BYTES) await refuse(new HttpError(413, 'File is too large (max 10 MB)'));
  // The quota was checked against the declared size.
  if (bytes !== upload.bytes) await refuse(new HttpError(400, 'The file changed while uploading. Please try it again.'));
  if (isScanConfigured) {
    try {
      await assertClean(await open());
    } catch (err) {
      if (err.status === 422) await refuse(err);
      throw err;
    }
  }
  return { stored: storage.describeUpload(upload.publicId, { ...type, bytes }), sha256 };
};

/**
 * Turns finished uploads into the pages of a record, in the order given. `save` gets the
 * pages. Each upload can be used once: if the first reply was lost and the app tries again,
 * the repeat is refused instead of making a second record.
 */
export const useUploads = async (user, ids, save) => {
  const claim = new mongoose.Types.ObjectId();
  const mine = { user: user.id, record: claim };
  const { modifiedCount } = await Upload.updateMany(
    { _id: trusted({ $in: ids }), user: user.id, record: null },
    { record: claim }
  );
  try {
    if (modifiedCount !== ids.length) {
      throw new HttpError(409, 'These files were already saved. Check your records.');
    }
    const uploads = await Upload.find(mine);
    const byId = new Map(uploads.map((u) => [String(u._id), u]));
    const pages = await Promise.all(ids.map((id) => toPage(byId.get(id))));
    const saved = await save(pages);
    await Upload.deleteMany(mine);
    return saved;
  } catch (err) {
    await Upload.updateMany(mine, { record: null });
    throw err;
  }
};

/** Deletes files that were uploaded but whose record was never saved. */
export const removeStaleUploads = async (filter = {}) => {
  const before = new Date(Date.now() - STALE_AFTER_MS);
  for (const upload of await Upload.find({ ...filter, createdAt: trusted({ $lt: before }) }).limit(100)) {
    try {
      // Saved, but the server stopped before forgetting the upload? Then the file is in use.
      if (await File.exists({ 'stored.publicId': upload.publicId })) await upload.deleteOne();
      else await forget(upload);
    } catch (err) {
      storage.logStorageError('cleanup', err); // tried again next time
    }
  }
};
