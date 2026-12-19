import mongoose from 'mongoose';

// What someone agreed to, or withdrew, and when. Entries are only added, never changed.
const consentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  purpose: { type: String, enum: ['privacy', 'child-profile', 'ai'], required: true },
  granted: { type: Boolean, required: true },
  version: { type: String, required: true }, // of the notice they were shown
  profile: { type: mongoose.Schema.Types.ObjectId, ref: 'Profile' }, // whose data it is about
  at: { type: Date, default: Date.now },
});

consentSchema.index({ user: 1, at: -1 });

export default mongoose.model('Consent', consentSchema);
