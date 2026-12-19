import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { features } from '../config/features.js';
import HttpError from '../utils/httpError.js';
import { signToken } from '../utils/token.js';
import { setRefreshCookie } from '../utils/refreshCookie.js';
import {
  inBackground,
  sendFailedLoginsEmail,
  sendVerificationEmail,
} from '../services/accountEmails.js';
import { audit } from '../services/audit.js';
import { recordConsent } from '../services/consent.js';
import { clearAttempts, reserveAttempt } from '../services/loginThrottle.js';
import { keepOnlySession, startSession } from '../services/sessions.js';
import { useTwoFactorCode } from '../services/twoFactor.js';

// Compared against when the email is unknown, so both login failure paths take the same time.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', 10);

// Starts a session: the refresh token goes in a cookie, the short-lived access token in the body.
const signIn = async (req, res, user) => {
  await audit(req, 'login', { user: user._id });
  const { session, refreshToken } = await startSession(user, req.get('User-Agent'));
  setRefreshCookie(res, refreshToken, session.expiresAt);
  return { user: user.toProfile(), token: signToken(user, session), features };
};

export const signup = async (req, res) => {
  const { email, firstName, lastName, password, privacyVersion } = req.valid.body;

  // A duplicate email surfaces as a duplicate-key error -> 409 in the error handler.
  const user = await User.create({ email, firstName, lastName, password, privacyVersion });
  await recordConsent(user._id, { purpose: 'privacy', granted: true });
  inBackground(sendVerificationEmail(user), 'a verification email');

  res.status(201).json({ data: await signIn(req, res, user) });
};

export const login = async (req, res) => {
  const { email, password, code } = req.valid.body;

  const { waitMs, startsLock } = await reserveAttempt(email);
  if (waitMs) {
    const minutes = Math.ceil(waitMs / 60000);
    res.set('Retry-After', String(Math.ceil(waitMs / 1000)));
    throw new HttpError(
      429,
      `Too many failed logins for this email. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`
    );
  }

  const user = await User.findOne({ email }).select('+password');
  const passwordOk = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

  const warnOwner = () => {
    if (user && startsLock) inBackground(sendFailedLoginsEmail(user), 'a failed login warning');
  };

  // Same response for unknown email and wrong password, so accounts can't be enumerated.
  if (!user || !passwordOk) {
    warnOwner();
    throw new HttpError(401, 'Invalid email or password');
  }

  if (user.twoFactorEnabled) {
    // Leaves the attempt counted, or a stolen password could reset the limit between guesses.
    if (!code) return res.json({ data: { twoFactorRequired: true } });
    if (!(await useTwoFactorCode(user._id, code))) {
      warnOwner();
      throw new HttpError(401, 'That code is incorrect or was already used');
    }
  }
  await clearAttempts(email);

  res.json({ data: await signIn(req, res, user) });
};

export const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;

  const user = await User.findById(req.user.id).select('+password');
  if (!user) throw new HttpError(404, 'User not found');

  if (!(await user.matchPassword(currentPassword))) {
    throw new HttpError(403, 'Current password is incorrect');
  }

  user.password = newPassword;
  user.tokenVersion += 1; // logs out every other session
  await user.save();
  await keepOnlySession(req.user.sessionId, user);

  res.json({ data: { token: signToken(user, { _id: req.user.sessionId }) } });
};
