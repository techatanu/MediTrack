// Privacy and account data: consent, access history, storage use, export and deletion.
import User from '../models/User.js';
import * as reports from '../repositories/reports.js';
import { deleteAccount, exportAccount } from '../services/accountData.js';
import { inBackground, sendAccountDeletedEmail } from '../services/accountEmails.js';
import { HISTORY_PAGE, accessHistory, audit } from '../services/audit.js';
import { listConsents, recordConsent } from '../services/consent.js';
import { logStorageError } from '../services/fileStorage.js';
import { storageUse } from '../services/quota.js';
import { useTwoFactorCode } from '../services/twoFactor.js';
import { clearRefreshCookie } from '../utils/refreshCookie.js';
import HttpError from '../utils/httpError.js';

// The password, and a login code if two-step login is on.
const confirmIdentity = async (req) => {
  const { currentPassword, code } = req.valid.body;
  const user = await User.findById(req.user.id).select('+password');
  if (!(await user.matchPassword(currentPassword))) {
    throw new HttpError(403, 'Current password is incorrect');
  }
  if (user.twoFactorEnabled && !(code && (await useTwoFactorCode(user._id, code)))) {
    throw new HttpError(403, 'Enter a current login code or a recovery code');
  }
  return user;
};

export const getConsents = async (req, res) => {
  const found = await listConsents(req.user);
  res.json({
    data: found.map(({ purpose, granted, version, profile, at }) => ({
      purpose, granted, version, profile, at,
    })),
  });
};

export const acceptPrivacy = async (req, res) => {
  const { privacyVersion } = req.valid.body;
  await recordConsent(req.user.id, { purpose: 'privacy', granted: true });
  await User.updateOne({ _id: req.user.id }, { privacyVersion });
  res.status(204).end();
};

export const setReminders = async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { remindersOff: !req.valid.body.enabled },
    { returnDocument: 'after' }
  );
  res.json({ data: user.toProfile() });
};

export const getStorageUse = async (req, res) => {
  res.json({ data: await storageUse(req.user.id) });
};

export const getAccessHistory = async (req, res) => {
  const { page } = req.valid.query;
  const { events, total } = await accessHistory(req.user, page);
  const titles = await reports.titlesOf(req.user, events.map((e) => e.record).filter(Boolean));
  res.json({
    data: events.map((e) => ({
      id: e._id,
      action: e.action,
      via: e.via,
      at: e.at,
      userAgent: e.userAgent ?? null,
      record: e.record ?? null,
      title: titles.get(String(e.record)) ?? null, // null once the record is deleted
    })),
    pagination: { total, page, pages: Math.ceil(total / HISTORY_PAGE), limit: HISTORY_PAGE },
  });
};

export const exportData = async (req, res) => {
  const user = await confirmIdentity(req);
  if (!user.emailVerified) throw new HttpError(403, 'Confirm your email address first');
  await audit(req, 'export');
  const zip = await exportAccount(req.user);
  // The reply has started by then, so a failure can only cut it off; a ZIP cut short won't open.
  zip.on('error', (err) => {
    logStorageError('export', err);
    res.destroy();
  });
  res.set({
    'Content-Type': 'application/zip',
    'Content-Disposition': 'attachment; filename="meditrack-export.zip"',
    'Cache-Control': 'no-store',
  });
  zip.outputStream.pipe(res);
};

export const deleteEverything = async (req, res) => {
  await confirmIdentity(req);
  let account;
  try {
    account = await deleteAccount(req.user);
  } catch (err) {
    logStorageError('delete account', err);
    throw new HttpError(502, 'Not everything could be deleted. Please log in and try again.');
  }
  inBackground(sendAccountDeletedEmail(account.email), 'an account deletion notice');
  clearRefreshCookie(res);
  res.status(204).end();
};
