import User from '../models/User.js';
import HttpError from '../utils/httpError.js';
import * as emails from '../services/accountEmails.js';
import { isEmailConfigured } from '../services/emailProvider.js';
import { clearAttempts } from '../services/loginThrottle.js';
import { endAllSessions } from '../services/sessions.js';

const BAD_LINK = 'This link has expired or was already used. Please ask for a new one.';
const EMAIL_DOWN = "We can't send email right now. Please try again later.";

export const verifyEmail = async (req, res) => {
  const found = await emails.useEmailToken(req.valid.body.token, 'verify');
  // Matching the address too: it may have changed since the link was sent.
  const result =
    found && (await User.updateOne({ _id: found.user, email: found.email }, { emailVerified: true }));
  if (!result?.matchedCount) throw new HttpError(400, BAD_LINK);
  res.status(204).end();
};

export const resendVerification = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user.emailVerified) {
    try {
      await emails.sendVerificationEmail(user);
    } catch {
      throw new HttpError(503, EMAIL_DOWN);
    }
  }
  res.status(204).end();
};

export const forgotPassword = async (req, res) => {
  if (!isEmailConfigured) throw new HttpError(503, EMAIL_DOWN);

  // Answer before looking the account up, so neither the reply nor its timing shows
  // whether it exists.
  res.status(202).json({
    data: { message: 'If that email has an account, we sent it a link to reset the password.' },
  });

  const send = async () => {
    const user = await User.findOne({ email: req.valid.body.email });
    if (user) await emails.sendPasswordResetEmail(user);
  };
  emails.inBackground(send(), 'a password reset email');
};

export const resetPassword = async (req, res) => {
  const { token, newPassword } = req.valid.body;
  const found = await emails.useEmailToken(token, 'reset');
  const user = found && (await User.findOne({ _id: found.user, email: found.email }));
  if (!user) throw new HttpError(400, BAD_LINK);

  user.password = newPassword;
  user.tokenVersion += 1; // ends every session
  user.emailVerified = true; // the link proves they can read this inbox
  await user.save();
  await Promise.all([
    endAllSessions(user._id),
    emails.cancelEmailTokens(user._id),
    clearAttempts(user.email),
  ]);

  emails.inBackground(emails.sendPasswordChangedEmail(user), 'a password change notice');
  res.status(204).end();
};
