import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { generateSecret, generateURI, verify } from 'otplib';
import { env } from '../config/env.js';
import User from '../models/User.js';

const RECOVERY_CODES = 8;
const DRIFT_SECONDS = 30; // allow the phone's clock to be one code early or late

// The secret has to be readable to check codes, so it is encrypted rather than hashed: a
// leaked database alone can't generate codes. Changing JWT_SECRET makes stored secrets
// unreadable; users then need a recovery code.
const key = Buffer.from(crypto.hkdfSync('sha256', env.JWT_SECRET, '', 'meditrack-totp', 32));

const encrypt = (text) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
};

const decrypt = (stored) => {
  const raw = Buffer.from(stored, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), {
    authTagLength: 16,
  });
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
};

const normalise = (code) => code.toLowerCase().replace(/[\s-]/g, '');
// Plain SHA-256 is enough here: recovery codes are 80 random bits, not guessable passwords.
const hashRecoveryCode = (code) =>
  crypto.createHash('sha256').update(normalise(code)).digest('hex');
const newRecoveryCode = () => crypto.randomBytes(10).toString('hex').match(/.{5}/g).join('-');

/** Stores a new secret that does nothing until enableTwoFactor() confirms a code from it. */
export const startTwoFactorSetup = async (user) => {
  const secret = generateSecret();
  await User.updateOne(
    { _id: user._id, twoFactorEnabled: mongoose.trusted({ $ne: true }) },
    { twoFactor: { secret: encrypt(secret) } }
  );
  return { secret, uri: generateURI({ issuer: 'MediTrack', label: user.email, secret }) };
};

// Accepts each code once: the update only matches if this time window is newer than the last.
const useTotpCode = async (userId, code) => {
  const user = await User.findById(userId).select('+twoFactor').lean();
  if (!user?.twoFactor?.secret) return false;

  let secret;
  try {
    secret = decrypt(user.twoFactor.secret);
  } catch {
    return false; // JWT_SECRET was changed
  }
  const result = await verify({ secret, token: code, epochTolerance: DRIFT_SECONDS });
  if (!result.valid) return false;

  const { modifiedCount } = await User.updateOne(
    {
      _id: userId,
      'twoFactor.secret': user.twoFactor.secret,
      'twoFactor.lastTimeStep': mongoose.trusted({ $not: { $gte: result.timeStep } }),
    },
    { 'twoFactor.lastTimeStep': result.timeStep }
  );
  return modifiedCount === 1;
};

const useRecoveryCode = async (userId, code) => {
  const hash = hashRecoveryCode(code);
  const { modifiedCount } = await User.updateOne(
    { _id: userId, 'twoFactor.recoveryHashes': hash },
    { $pull: { 'twoFactor.recoveryHashes': hash } }
  );
  return modifiedCount === 1;
};

/** Checks and uses up an authenticator or recovery code. */
export const useTwoFactorCode = (userId, code) =>
  /^\d{6}$/.test(normalise(code))
    ? useTotpCode(userId, normalise(code))
    : useRecoveryCode(userId, code);

/** @returns {Promise<string[] | null>} recovery codes to show once, or null if the code is wrong */
export const enableTwoFactor = async (userId, code) => {
  if (!(await useTwoFactorCode(userId, code))) return null;
  const recoveryCodes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
  await User.updateOne(
    { _id: userId },
    { twoFactorEnabled: true, 'twoFactor.recoveryHashes': recoveryCodes.map(hashRecoveryCode) }
  );
  return recoveryCodes;
};

export const disableTwoFactor = (userId) =>
  User.updateOne({ _id: userId }, { twoFactorEnabled: false, $unset: { twoFactor: 1 } });
