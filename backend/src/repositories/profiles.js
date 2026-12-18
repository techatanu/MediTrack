import Profile from '../models/Profile.js';

/** The profile for the account holder's own records, created the first time it's needed. */
export const ensureSelfProfile = async (userId) => {
  const self = { user: userId, relationship: 'self' };
  const upsert = () =>
    Profile.findOneAndUpdate(self, { $setOnInsert: { createdAt: new Date() } }, {
      upsert: true,
      returnDocument: 'after',
    });
  try {
    return await upsert();
  } catch (err) {
    if (err.code !== 11000) throw err;
    return upsert(); // another request created it a moment ago
  }
};
