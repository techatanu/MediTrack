import { can, scopeFor } from '../policies/access.js';

/**
 * Access to a collection whose documents belong to a user. Every query carries the
 * access filter, so a controller can't forget it. Missing and forbidden both come back
 * as null, so callers can't reveal that someone else's document exists.
 */
export const ownedCollection = (Model) => {
  // The access filter goes last, so nothing passed in can override it.
  const filterFor = (user, action, filter = {}) => ({ ...filter, ...scopeFor(user, action) });

  return {
    find: (user, filter) => Model.find(filterFor(user, 'read', filter)),

    findOne: (user, filter) => Model.findOne(filterFor(user, 'read', filter)),

    count: (user, filter) => Model.countDocuments(filterFor(user, 'read', filter)),

    findById: async (user, action, id) => {
      const doc = await Model.findOne(filterFor(user, action, { _id: id }));
      return can(user, action, doc) ? doc : null;
    },

    create: (user, fields) => Model.create({ ...fields, user: user.id }),

    createMany: (user, list) =>
      Model.insertMany(list.map((fields) => ({ ...fields, user: user.id }))),

    update: (user, id, fields) =>
      Model.findOneAndUpdate(
        filterFor(user, 'update', { _id: id }),
        { $set: fields },
        { returnDocument: 'after', runValidators: true }
      ),

    updateMany: (user, filter, change) => Model.updateMany(filterFor(user, 'update', filter), change),

    removeMany: (user, filter) => Model.deleteMany(filterFor(user, 'delete', filter)),

    /** @returns {Promise<boolean>} false if there was nothing this user may delete */
    remove: async (user, id) =>
      (await Model.deleteOne(filterFor(user, 'delete', { _id: id }))).deletedCount === 1,
  };
};
