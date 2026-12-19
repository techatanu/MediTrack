const pad = (n) => String(n).padStart(2, '0');

/** Today (or another moment) in the user's own timezone, as YYYY-MM-DD for a date input. */
export const toDateInput = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// Record dates have no time: they are stored as midnight UTC, so they are shown in UTC too.
// Otherwise they would be a day early west of Greenwich.
const utc = (options) => (value) =>
  new Date(value).toLocaleDateString(undefined, { timeZone: 'UTC', ...options });

export const formatDate = utc({ day: 'numeric', month: 'short', year: 'numeric' });
export const formatMonth = utc({ month: 'long', year: 'numeric' });
/** A stored date as YYYY-MM-DD. */
export const storedDateInput = (value) => (value ? String(value).slice(0, 10) : '');
