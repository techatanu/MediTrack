import mongoose from 'mongoose';

// A single-use link sent by email. Only the hash is stored, like a password.
const emailTokenSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  purpose: { type: String, enum: ['verify', 'reset'], required: true },
  email: { type: String, required: true }, // the address it proves ownership of
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

export default mongoose.model('EmailToken', emailTokenSchema);
