// The one place that decides who may do what with a user's data. There are two kinds of
// viewer: the owner, { id }, and someone holding a share link, { id, share }, who may only
// read the records in it. Both functions below describe the same rule and change together.
import mongoose from 'mongoose';

const ACTIONS = new Set(['read', 'update', 'delete', 'link']); // link: attach a doctor to a report

const shares = ({ share }, id) => share.records.some((shared) => String(shared) === String(id));

/** May this viewer do this to this resource? Anything unknown is refused. */
export const can = (viewer, action, resource) => {
  if (!viewer?.id || !resource?.user || !ACTIONS.has(action)) return false;
  if (String(resource.user) !== String(viewer.id)) return false;
  if (!viewer.share) return true;
  return action === 'read' && (shares(viewer, resource._id) || shares(viewer, resource.record));
};

/** The same rule as a query filter. Throws rather than return a filter that matches everyone. */
export const scopeFor = (viewer, action) => {
  if (!viewer?.id || !ACTIONS.has(action) || (viewer.share && action !== 'read')) {
    throw new Error(`No access rule for "${action}"`);
  }
  if (!viewer.share) return { user: viewer.id };
  const shared = () => mongoose.trusted({ $in: viewer.share.records });
  // A record itself, or a file belonging to one.
  return { user: viewer.id, $and: [{ $or: [{ _id: shared() }, { record: shared() }] }] };
};
