import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import Share from '../models/Share.js';
import HttpError from '../utils/httpError.js';

const MAX_WRONG_PINS = 5;
const HOUR_MS = 60 * 60 * 1000;
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

export const isActive = (share) =>
  !share.revokedAt && share.expiresAt > new Date() && share.wrongPins < MAX_WRONG_PINS;

export const createShare = async (user, { records, healthCard, hours, pin, label }) => {
  const token = randomBytes(32).toString('base64url');
  const share = await Share.create({
    user: user.id,
    tokenHash: sha256(token),
    records,
    healthCard,
    label,
    pinHash: pin && (await bcrypt.hash(pin, 10)),
    expiresAt: new Date(Date.now() + hours * HOUR_MS),
  });
  return { share, token }; // the token itself is never stored, so this is the only time it's known
};

export const listShares = (user) => Share.find({ user: user.id }).sort({ createdAt: -1 }).limit(50);

/** @returns {Promise<boolean>} false if this user has no such share */
export const revokeShare = async (user, id) =>
  (await Share.updateOne({ _id: id, user: user.id }, { revokedAt: new Date() })).matchedCount === 1;

/**
 * Finds the share a visitor's link is for, checking its PIN.
 * The reply is the same for a wrong, expired, revoked or locked link.
 */
export const openShare = async ({ token, pin }) => {
  const gone = () => new HttpError(404, 'This link has expired or was turned off. Ask for a new one.');
  const found = await Share.findOne({ tokenHash: sha256(token) });
  if (!found || !isActive(found)) throw gone();
  if (!found.pinHash) return found;
  if (!pin) throw new HttpError(401, 'Enter the PIN you were given');

  // Counted before checking, so guesses sent at the same moment can't get past the limit.
  const counted = await Share.findOneAndUpdate(
    { _id: found._id, wrongPins: mongoose.trusted({ $lt: MAX_WRONG_PINS }) },
    { $inc: { wrongPins: 1 } }
  );
  if (!counted) throw gone();
  if (!(await bcrypt.compare(pin, found.pinHash))) throw new HttpError(401, 'That PIN is not right');
  await Share.updateOne({ _id: found._id }, { wrongPins: 0 });
  return found;
};
