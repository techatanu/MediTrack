import mongoose from 'mongoose';

// Permission to send one file straight to storage. Becomes a File when its record is saved;
// otherwise the file is deleted after a day (services/uploads.js).
const uploadSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  publicId: { type: String, required: true },
  format: { type: String, required: true }, // as declared; Cloudinary needs it in download links
  bytes: { type: Number, required: true }, // as declared; the real size is checked on saving
  // The record being saved with this file. Set atomically, so a repeated save can't use it too.
  record: { type: mongoose.Schema.Types.ObjectId, default: null },
  createdAt: { type: Date, default: Date.now },
});

uploadSchema.index({ user: 1 });
uploadSchema.index({ createdAt: 1 });

export default mongoose.model('Upload', uploadSchema);
