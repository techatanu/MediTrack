import mongoose from 'mongoose';

// The text of one page of a PDF, for searching inside documents. Deleted with its file.
const pageTextSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  record: { type: mongoose.Schema.Types.ObjectId, ref: 'Record', required: true },
  file: { type: mongoose.Schema.Types.ObjectId, ref: 'File', required: true },
  page: { type: Number, required: true },
  text: { type: String, required: true },
});

pageTextSchema.index({ file: 1, page: 1 }, { unique: true });
pageTextSchema.index({ user: 1, record: 1 });

export default mongoose.model('PageText', pageTextSchema);
