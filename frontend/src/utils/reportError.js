import { API_BASE_URL } from './api';

const MAX_REPORTS = 5; // per visit: a crash in a loop shouldn't flood the server
let sent = 0;

/**
 * Tells our own server that the app crashed: the kind of error, where in the code, and which
 * screen. Never the message or the record's id, because those can say something about health.
 */
export const reportError = (error) => {
  if (!import.meta.env.PROD || sent >= MAX_REPORTS) return;
  sent += 1;
  const page = window.location.pathname.replace(/[a-f\d]{24}/gi, ':id').slice(0, 100);
  const stack = String(error?.stack ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^at |@https?:/.test(line)) // skips the first line, which has the message
    .slice(0, 10)
    .map((line) => line.slice(0, 200));
  const name = /^[\w$. ]{1,60}$/.test(error?.name) ? error.name : 'Error';
  fetch(`${API_BASE_URL}/client-errors`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, stack, page }),
    keepalive: true,
  }).catch(() => {});
};

export const reportCrashes = () => {
  window.addEventListener('error', (event) => event.error && reportError(event.error));
  // Failed requests are shown to the user and logged by the server already.
  window.addEventListener('unhandledrejection', ({ reason }) => !reason?.isAxiosError && reportError(reason));
};
