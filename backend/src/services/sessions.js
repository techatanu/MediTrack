import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import User from '../models/User.js';

const SESSION_DAYS = 30;
// Two tabs can refresh at the same moment with the same cookie. For this long after a
// rotation the previous token is treated as that race rather than as theft.
const REUSE_GRACE_MS = 10 * 1000;

const randomToken = (bytes) => crypto.randomBytes(bytes).toString('base64url');
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const notExpired = () => ({ expiresAt: mongoose.trusted({ $gt: new Date() }) });

const parseRefreshToken = (token) => {
  const match = /^([\w-]{22})\.([\w-]{43})$/.exec(typeof token === 'string' ? token : '');
  return match && { family: match[1], hash: sha256(match[2]) };
};

export const startSession = async (user, userAgent) => {
  const secret = randomToken(32);
  const session = await Session.create({
    user: user._id,
    family: randomToken(16),
    tokenHash: sha256(secret),
    tokenVersion: user.tokenVersion,
    userAgent: userAgent?.slice(0, 300),
    expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000),
  });
  return { session, refreshToken: `${session.family}.${secret}` };
};

/**
 * Exchanges a refresh token for the next one. Returns null if it isn't valid.
 * `refreshToken` is undefined when another tab has just rotated it: the browser already
 * has the newer cookie. Any other use of an old token means it was copied, so the whole
 * session ends for both the thief and the owner.
 */
export const refreshSession = async (token) => {
  const parsed = parseRefreshToken(token);
  if (!parsed) return null;
  const { family, hash } = parsed;

  const secret = randomToken(32);
  const now = new Date();
  // Matching on tokenHash makes rotation atomic: only one of several racing requests wins.
  const rotated = await Session.findOneAndUpdate(
    { family, tokenHash: hash, ...notExpired() },
    { tokenHash: sha256(secret), previousTokenHash: hash, rotatedAt: now, lastUsedAt: now },
    { returnDocument: 'after' }
  );
  const session = rotated ?? (await Session.findOne({ family, ...notExpired() }));
  if (!session) return null;

  const justRotated =
    session.previousTokenHash === hash && now - session.rotatedAt < REUSE_GRACE_MS;
  const user = await User.findById(session.user);
  if ((!rotated && !justRotated) || user?.tokenVersion !== session.tokenVersion) {
    await session.deleteOne();
    return null;
  }

  return { user, session, refreshToken: rotated ? `${family}.${secret}` : undefined };
};

export const isSessionActive = (sessionId, userId) =>
  Session.exists({ _id: sessionId, user: userId, ...notExpired() });

export const listSessions = (userId) =>
  Session.find({ user: userId, ...notExpired() }).sort({ lastUsedAt: -1 }).lean();

/** @returns {Promise<boolean>} false if this user has no such session */
export const endSession = async (sessionId, userId) =>
  (await Session.deleteOne({ _id: sessionId, user: userId })).deletedCount === 1;

export const endSessionByToken = async (token) => {
  const parsed = parseRefreshToken(token);
  if (parsed) await Session.deleteOne({ family: parsed.family });
};

export const endAllSessions = (userId) => Session.deleteMany({ user: userId });

// After a password change: keep only the device that made it.
export const keepOnlySession = async (sessionId, user) => {
  await Session.updateOne({ _id: sessionId, user: user._id }, { tokenVersion: user.tokenVersion });
  await Session.deleteMany({ user: user._id, _id: mongoose.trusted({ $ne: sessionId }) });
};
