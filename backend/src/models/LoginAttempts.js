import mongoose from 'mongoose';

// Consecutive failed logins for one email address, whether or not it has an account.
const loginAttemptsSchema = new mongoose.Schema({
  _id: String, // hash of the email
  failures: Number,
  lockedUntil: Date,
  expiresAt: { type: Date, index: { expires: 0 } },
});

export default mongoose.model('LoginAttempts', loginAttemptsSchema);
