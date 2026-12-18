import mongoose from 'mongoose';

// One signed-in device. Deleting the document signs that device out immediately.
const sessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Random id carried in the refresh token. Unlike _id it is never shown to anyone, so
    // only someone who held one of this session's tokens can trigger reuse detection.
    family: { type: String, required: true, unique: true },
    // SHA-256 of the current refresh token secret, and of the one it replaced.
    tokenHash: { type: String, required: true },
    previousTokenHash: String,
    rotatedAt: Date,
    // User.tokenVersion at login. A password change bumps the user's, ending older sessions.
    tokenVersion: { type: Number, required: true },
    userAgent: String,
    lastUsedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: { expires: 0 } }, // MongoDB deletes it then
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.model('Session', sessionSchema);
