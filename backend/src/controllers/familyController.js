// Family profiles (/api/profiles). The account itself is in profileController.js.
import * as profiles from '../repositories/profiles.js';
import { idsOfProfile } from '../repositories/reportsV2.js';
import { audit } from '../services/audit.js';
import { hasChildConsent, recordConsent } from '../services/consent.js';
import { deleteReportWithFiles } from '../services/records.js';
import definedOnly from '../utils/definedOnly.js';
import HttpError from '../utils/httpError.js';

const notFound = () => new HttpError(404, 'Profile not found');

// India's DPDP Act asks for a parent's consent before keeping the data of anyone under 18.
const ADULT_AGE = 18;
const isChild = ({ dateOfBirth }) => {
  if (!dateOfBirth) return false;
  const adultFrom = new Date(dateOfBirth);
  adultFrom.setUTCFullYear(adultFrom.getUTCFullYear() + ADULT_AGE);
  return adultFrom > new Date();
};
const needsGuardian = () =>
  new HttpError(400, 'Confirm that you are the parent or guardian of this child');
const recordGuardian = (user, profile) =>
  recordConsent(user.id, { purpose: 'child-profile', granted: true, profile: profile._id });

export const listProfiles = async (req, res) => {
  res.json({ data: await profiles.list(req.user) });
};

export const createProfile = async (req, res) => {
  const { guardianConsent, ...fields } = req.valid.body;
  if (isChild(fields) && !guardianConsent) throw needsGuardian();
  const profile = await profiles.create(req.user, fields);
  if (!profile) throw new HttpError(409, 'You can have up to 6 profiles');
  if (isChild(fields)) await recordGuardian(req.user, profile);
  res.status(201).json({ data: profile });
};

export const updateProfile = async (req, res) => {
  const profile = await profiles.get(req.user, 'update', req.valid.params.id);
  if (!profile) throw notFound();
  const { guardianConsent, ...fields } = req.valid.body;
  const updates = definedOnly(fields);
  if (profile.relationship === 'self' && (updates.name || updates.relationship)) {
    throw new HttpError(400, 'Change your own name in your account settings');
  }
  if (profile.relationship !== 'self' && isChild({ ...profile.toObject(), ...updates })) {
    if (!(await hasChildConsent(req.user, profile._id))) {
      if (!guardianConsent) throw needsGuardian();
      await recordGuardian(req.user, profile);
    }
  }
  res.json({ data: await profiles.update(req.user, profile, updates) });
};

export const deleteProfile = async (req, res) => {
  const profile = await profiles.get(req.user, 'delete', req.valid.params.id);
  if (!profile) throw notFound();
  if (profile.relationship === 'self') {
    throw new HttpError(400, 'Your own profile cannot be deleted');
  }
  // The profile goes last: if a file can't be deleted, it is still there to try again.
  for (const id of await idsOfProfile(req.user, profile._id)) {
    await deleteReportWithFiles(req.user, id);
  }
  await profiles.remove(req.user, profile._id);
  await audit(req, 'profile.delete');
  res.status(204).end();
};
