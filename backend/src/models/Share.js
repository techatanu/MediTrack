import mongoose from 'mongoose';

// A read-only link to chosen records for someone without an account, such as a doctor.
const shareSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  tokenHash: { type: String, required: true, unique: true },
  label: String, // the owner's note of who it is for; never shown to the visitor
  records: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Record' }],
  healthCard: { type: mongoose.Schema.Types.ObjectId, ref: 'Profile' },
  pinHash: String,
  wrongPins: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  revokedAt: Date,
  createdAt: { type: Date, default: Date.now },
});

shareSchema.index({ user: 1, createdAt: -1 });

export default mongoose.model('Share', shareSchema);
