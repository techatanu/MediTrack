// Family profiles (/api/profiles). The account itself is in profileController.js.
import * as profiles from '../repositories/profiles.js';
import { idsOfProfile } from '../repositories/reportsV2.js';
import { deleteReportWithFiles } from '../services/records.js';
import definedOnly from '../utils/definedOnly.js';
import HttpError from '../utils/httpError.js';

const notFound = () => new HttpError(404, 'Profile not found');

export const listProfiles = async (req, res) => {
  res.json({ data: await profiles.list(req.user) });
};

export const createProfile = async (req, res) => {
  const profile = await profiles.create(req.user, req.valid.body);
  if (!profile) throw new HttpError(409, 'You can have up to 6 profiles');
  res.status(201).json({ data: profile });
};

export const updateProfile = async (req, res) => {
  const profile = await profiles.get(req.user, 'update', req.valid.params.id);
  if (!profile) throw notFound();
  const updates = definedOnly(req.valid.body);
  if (profile.relationship === 'self' && (updates.name || updates.relationship)) {
    throw new HttpError(400, 'Change your own name in your account settings');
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
  res.status(204).end();
};
