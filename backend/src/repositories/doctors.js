import Doctor from '../models/Doctor.js';
import { ownedCollection } from './owned.js';
import * as reports from './reports.js';

const doctors = ownedCollection(Doctor);

export const list = (user) => doctors.find(user);
export const { create, update } = doctors;

/** May this user attach this doctor to their reports? */
export const canLink = async (user, id) => Boolean(await doctors.findById(user, 'link', id));

/** @returns {Promise<boolean>} false if there was nothing this user may delete */
export const remove = async (user, id) => {
  if (!(await doctors.findById(user, 'delete', id))) return false;
  // Unlink first: if the delete then fails, no report points at a missing doctor.
  await reports.unlinkDoctor(user, id);
  return doctors.remove(user, id);
};
