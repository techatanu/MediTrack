import crypto from 'node:crypto';
import mongoose from 'mongoose';
import LoginAttempts from '../models/LoginAttempts.js';

const FREE_ATTEMPTS = 5;
const FIRST_LOCK_MS = 60 * 1000;
// Capped, because anyone who knows an email address can trigger its lock.
const MAX_LOCK_MS = 15 * 60 * 1000;
const FORGET_AFTER_MS = 24 * 60 * 60 * 1000;
const DUPLICATE_KEY = 11000;

const keyFor = (email) => crypto.createHash('sha256').update(email).digest('hex');

/**
 * Counts a login attempt as failed before the password is checked, so parallel guesses
 * can't all slip in ahead of the count. Call clearAttempts() if the login succeeds.
 * @returns {Promise<{ waitMs: number, startsLock?: boolean }>} waitMs is 0 if the attempt may go
 *   ahead; startsLock is true for the attempt that reaches the limit, if it fails
 */
export const reserveAttempt = async (email) => {
  const _id = keyFor(email);
  const now = new Date();
  const lockMs = {
    $min: [
      MAX_LOCK_MS,
      { $multiply: [FIRST_LOCK_MS, { $pow: [2, { $subtract: ['$failures', FREE_ATTEMPTS] }] }] },
    ],
  };

  // Two simultaneous first attempts can collide on insert, hence the second try.
  for (let tries = 0; tries < 2; tries += 1) {
    try {
      const { failures } = await LoginAttempts.findOneAndUpdate(
        { _id, lockedUntil: mongoose.trusted({ $not: { $gt: now } }) },
        [
          { $set: { failures: { $add: [{ $ifNull: ['$failures', 0] }, 1] } } },
          {
            $set: {
              lockedUntil: {
                $cond: [{ $gte: ['$failures', FREE_ATTEMPTS] }, { $add: [now, lockMs] }, null],
              },
              expiresAt: new Date(now.getTime() + FORGET_AFTER_MS),
            },
          },
        ],
        { upsert: true, updatePipeline: true, returnDocument: 'after' }
      );
      return { waitMs: 0, startsLock: failures === FREE_ATTEMPTS };
    } catch (err) {
      // While locked the filter matches nothing, so the upsert hits the existing _id.
      if (err.code !== DUPLICATE_KEY) throw err;
      const { lockedUntil } = (await LoginAttempts.findById(_id).lean()) ?? {};
      if (lockedUntil > now) return { waitMs: lockedUntil - now };
    }
  }
  return { waitMs: FIRST_LOCK_MS };
};

export const clearAttempts = (email) => LoginAttempts.deleteOne({ _id: keyFor(email) });
