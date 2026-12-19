import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import EmailToken from '../models/EmailToken.js';
import { logger } from '../utils/logger.js';
import { isEmailConfigured, sendEmail } from './emailProvider.js';

const VERIFY_HOURS = 24;
const RESET_MINUTES = 30;
const MAX_ACTIVE_RESETS = 3; // so nobody can flood someone's inbox

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const notExpired = () => ({ expiresAt: mongoose.trusted({ $gt: new Date() }) });

// The token goes after '#', which browsers never send to a server, so it stays out of
// access logs and Referer headers.
const createLink = async (user, purpose, path, lifetimeMs) => {
  if (!isEmailConfigured) throw new Error('Email is not configured');
  const token = crypto.randomBytes(32).toString('base64url');
  await EmailToken.create({
    user: user._id,
    purpose,
    email: user.email,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + lifetimeMs),
  });
  return `${env.FRONTEND_URL.replace(/\/$/, '')}${path}#token=${token}`;
};

/**
 * Uses up a token. The atomic delete means a link can't be used twice, even at once.
 * @returns {Promise<{ user: ObjectId, email: string } | null>}
 */
export const useEmailToken = (token, purpose) =>
  EmailToken.findOneAndDelete({ tokenHash: sha256(token), purpose, ...notExpired() }).lean();

export const cancelEmailTokens = (userId) => EmailToken.deleteMany({ user: userId });

export const sendVerificationEmail = async (user) => {
  const link = await createLink(user, 'verify', '/verify-email', VERIFY_HOURS * 60 * 60 * 1000);
  await sendEmail({
    to: user.email,
    subject: 'Confirm your email for MediTrack',
    text: `Please confirm that this is your email address:\n\n${link}\n\nThe link works once and expires in ${VERIFY_HOURS} hours. If you didn't create a MediTrack account, you can ignore this email.`,
  });
};

export const sendPasswordResetEmail = async (user) => {
  const active = await EmailToken.countDocuments({
    user: user._id,
    purpose: 'reset',
    ...notExpired(),
  });
  if (active >= MAX_ACTIVE_RESETS) return;

  const link = await createLink(user, 'reset', '/reset-password', RESET_MINUTES * 60 * 1000);
  await sendEmail({
    to: user.email,
    subject: 'Reset your MediTrack password',
    text: `To choose a new password, open this link:\n\n${link}\n\nIt works once and expires in ${RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email and your password stays the same.`,
  });
};

export const sendPasswordChangedEmail = (user) =>
  sendEmail({
    to: user.email,
    subject: 'Your MediTrack password was changed',
    text: 'Your MediTrack password was just changed using a link sent to this address, and every device was signed out.\n\nIf this wasn\'t you, someone may be able to read your email. Secure your email account first, then use "Forgot password?" on the MediTrack login page.',
  });

export const sendFailedLoginsEmail = (user) =>
  sendEmail({
    to: user.email,
    subject: 'Several failed logins to your MediTrack account',
    text: "Someone entered a wrong password or login code for your MediTrack account several times, so logins are paused for a short time.\n\nIf this was you, wait a minute and try again. If it wasn't, your account is still protected. Make sure your password isn't used on any other site, and consider turning on two-step login in your profile.",
  });

// Says nothing about what the visit is for: emails can be read by others, and pass through
// another company.
export const sendFollowUpEmail = (user, recordId, date) => {
  const day = date.toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const site = env.FRONTEND_URL.replace(/\/$/, '');
  return sendEmail({
    to: user.email,
    subject: 'Reminder: you have a follow-up soon',
    text: `You set a follow-up for ${day}.\n\nSee the record: ${site}/reports/${recordId}\n\nTo stop these reminders, turn them off in your account: ${site}/profile`,
  });
};

export const sendAccountDeletedEmail = (email) =>
  sendEmail({
    to: email,
    subject: 'Your MediTrack account was deleted',
    text: 'Your MediTrack account was deleted, with all of its records and files.\n\nBackup copies, if any exist, are overwritten within 30 days. Thank you for using MediTrack.',
  });

/** For emails the request shouldn't wait for or fail over. Logs no address or message text. */
export const inBackground = (promise, description) => {
  promise.catch((err) => {
    const reason = /^Email (provider answered \d+|is not configured)$/.test(err.message)
      ? err.message
      : err.name;
    logger.error({ reason }, `Could not send ${description}`);
  });
};
