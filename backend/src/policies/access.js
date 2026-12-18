// The one place that decides who may do what with a user's data.
// Today only the owner may do anything. Family access and share links will extend
// these two functions together, so queries and checks can't drift apart.

const ACTIONS = new Set(['read', 'update', 'delete', 'link']); // link: attach a doctor to a report

/** May this user do this to this resource? Anything unknown is refused. */
export const can = (user, action, resource) =>
  Boolean(user?.id && resource?.user && ACTIONS.has(action)) &&
  String(resource.user) === String(user.id);

/** The same rule as a query filter. Throws rather than return a filter that matches everyone. */
export const scopeFor = (user, action) => {
  if (!user?.id || !ACTIONS.has(action)) throw new Error(`No access rule for "${action}"`);
  return { user: user.id };
};
