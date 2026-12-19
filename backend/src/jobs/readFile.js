// Reads the text inside uploaded PDFs, so search finds words in the documents themselves.
import mongoose from 'mongoose';
import File from '../models/File.js';
import PageText from '../models/PageText.js';
import * as storage from '../services/fileStorage.js';
import { parseLegacyFileUrl } from '../utils/legacyFileUrl.js';
import { readRecord } from './readRecord.js';
import { pdfText } from './pdfText.js';

const BATCH = 200;
const PDF = 'application/pdf';

/** Ids of PDFs still to be read, oldest first. Includes ones from before this existed. */
export const unreadFiles = async () => {
  const found = await File.find({
    readAt: null,
    status: mongoose.trusted({ $ne: 'failed' }),
    $or: [{ 'stored.mimeType': PDF }, { legacyUrl: mongoose.trusted({ $regex: '\\.pdf$', $options: 'i' }) }],
  })
    .sort({ _id: 1 })
    .limit(BATCH)
    .select('_id')
    .lean();
  return found.map((f) => String(f._id));
};

/** Safe to run twice, or after the file was deleted. Throws if storage can't be reached. */
export const readFile = async (id) => {
  const file = await File.findById(id);
  if (!file) return;
  const stream = await storage.openFile(file.stored ?? parseLegacyFileUrl(file.legacyUrl));
  if (!stream) throw new Error('File is not in storage');
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);

  const { problem, pageCount, pages } = await pdfText(Buffer.concat(chunks));
  if (problem) {
    await File.updateOne({ _id: id }, { status: 'failed', problem });
    return;
  }
  const texts = pages.map((text, i) => ({ page: i + 1, text })).filter((p) => p.text);
  await PageText.bulkWrite(
    texts.map(({ page, text }) => ({
      updateOne: {
        filter: { file: file._id, page },
        update: { $set: { user: file.user, record: file.record, text } },
        upsert: true,
      },
    })),
    { ordered: false }
  ).catch((err) => {
    // The same job running twice: the other one has written the page.
    if (err.code !== 11000) throw err;
  });
  const { matchedCount } = await File.updateOne(
    { _id: id },
    { $set: { status: 'ready', pageCount, readAt: new Date() }, $unset: { problem: 1 } }
  );
  // Deleted while it was being read: its text must not stay behind.
  if (!matchedCount) await PageText.deleteMany({ file: file._id });
  else await readRecord(file.record);
};

/** After the last try. The file itself still opens; only its text can't be searched. */
export const giveUpOnFile = (id) =>
  File.updateOne({ _id: id }, { status: 'failed', problem: 'unavailable' });
