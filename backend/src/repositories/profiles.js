import Profile, { MAX_PROFILES } from '../models/Profile.js';
import User from '../models/User.js';
import { ownedCollection } from './owned.js';

const profiles = ownedCollection(Profile);
const SELF_SLOT = 0;
// For the account holder these live on User, so there is only one copy to keep right.
const ON_USER = ['dateOfBirth', 'gender', 'bloodGroup'];

/** The profile for the account holder's own records, created the first time it's needed. */
export const ensureSelfProfile = async (userId) => {
  const self = { user: userId, relationship: 'self' };
  const upsert = () =>
    Profile.findOneAndUpdate(
      self,
      { $setOnInsert: { slot: SELF_SLOT, createdAt: new Date() } },
      { upsert: true, returnDocument: 'after' }
    );
  try {
    return await upsert();
  } catch (err) {
    if (err.code !== 11000) throw err;
    return upsert(); // another request created it a moment ago
  }
};

const withAccountDetails = (profile, account) => {
  const json = profile.toJSON();
  delete json.slot;
  if (profile.relationship !== 'self') return json;
  return {
    ...json,
    name: [account.firstName, account.lastName].filter(Boolean).join(' '),
    ...Object.fromEntries(ON_USER.map((field) => [field, account[field]])),
  };
};

/** Every profile of the account, the account holder first. */
export const list = async (user) => {
  await ensureSelfProfile(user.id);
  const [found, account] = await Promise.all([
    profiles.find(user).sort({ slot: 1 }),
    User.findById(user.id),
  ]);
  return found.map((profile) => withAccountDetails(profile, account));
};

/** @returns the new profile, or null if the account already has the maximum */
export const create = async (user, fields) => {
  await ensureSelfProfile(user.id);
  for (let slot = SELF_SLOT + 1; slot < MAX_PROFILES; slot += 1) {
    try {
      return withAccountDetails(await profiles.create(user, { ...fields, slot }));
    } catch (err) {
      if (err.code !== 11000) throw err; // that slot is taken; try the next
    }
  }
  return null;
};

export const get = (user, action, id) => profiles.findById(user, action, id);

export const update = async (user, profile, fields) => {
  const isSelf = profile.relationship === 'self';
  const entries = Object.entries(fields);
  if (isSelf) {
    const own = Object.fromEntries(entries.filter(([field]) => ON_USER.includes(field)));
    if (Object.keys(own).length) await User.updateOne({ _id: user.id }, { $set: own });
  }
  const rest = entries.filter(([field]) => !(isSelf && ON_USER.includes(field)));
  const [updated, account] = await Promise.all([
    profiles.update(user, profile._id, Object.fromEntries(rest)),
    User.findById(user.id),
  ]);
  return updated && withAccountDetails(updated, account);
};

export const { remove } = profiles;
