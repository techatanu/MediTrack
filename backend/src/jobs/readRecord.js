// Looks for lab values and medicines in the text of a record's files, for the user to check.
import mongoose from 'mongoose';
import File from '../models/File.js';
import PageText from '../models/PageText.js';
import Record from '../models/Record.js';
import { extract } from '../services/extract/rules.js';

/** Never touches a record the user has already reviewed. */
export const readRecord = async (recordId) => {
  const files = await File.find({ record: recordId }).sort({ position: 1 }).select('_id').lean();
  const texts = await PageText.find({ record: recordId }).sort({ page: 1 }).lean();
  // `file` is the file's place in the record, so the review screen can say where to look.
  const pages = files.flatMap((file, i) =>
    texts.filter((t) => String(t.file) === String(file._id)).map((t) => ({ page: i + 1, text: t.text }))
  );
  if (!pages.length) return;
  const found = extract(pages);
  if (!found.labs.length && !found.medicines.length) return;
  await Record.updateOne(
    { _id: recordId, 'reading.status': mongoose.trusted({ $ne: 'reviewed' }) },
    { reading: { status: 'needs-review', found } }
  );
};
