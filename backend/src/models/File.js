import mongoose from 'mongoose';
import storedFileSchema from './storedFile.js';

// One uploaded file of a record. Has either `stored` or, for old uploads, `legacyUrl`.
const fileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  record: { type: mongoose.Schema.Types.ObjectId, ref: 'Record', required: true },
  position: { type: Number, default: 0 }, // page order within the record
  stored: { type: storedFileSchema, default: undefined },
  // Public URL from before storage was private; see scripts/make-uploads-private.js.
  legacyUrl: String,
  sha256: String, // unknown for files uploaded before this was recorded
  pageCount: Number,
  // Reading the text of a PDF for search; see jobs/readFile.js. The file opens either way.
  status: { type: String, enum: ['processing', 'ready', 'failed'], default: 'ready' },
  problem: { type: String, enum: ['password', 'damaged', 'unavailable'] }, // why it failed
  readAt: Date,
  createdAt: { type: Date, default: Date.now },
});

fileSchema.index({ user: 1, record: 1, position: 1 });
fileSchema.index({ user: 1, sha256: 1 }); // finding duplicates

fileSchema.index({ readAt: 1, status: 1 }); // finding PDFs still to be read

export default mongoose.model('File', fileSchema);
