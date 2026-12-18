import { env } from '../config/env.js';

const TIMEOUT_MS = 10 * 1000;

// Both are HTTP APIs: Render's free plan blocks the SMTP ports.
const brevo = {
  url: 'https://api.brevo.com/v3/smtp/email',
  headers: { 'api-key': env.BREVO_API_KEY },
  body: ({ to, subject, text }) => ({
    sender: { name: 'MediTrack', email: env.EMAIL_FROM },
    to: [{ email: to }],
    subject,
    textContent: text,
    // The API requires HTML; our text has no user-supplied parts, so it needs no escaping.
    htmlContent: `<div style="white-space: pre-line">${text}</div>`,
  }),
};

// Local development: a fake inbox at http://localhost:8025 (see docker-compose.yml).
const mailpit = {
  url: `${env.MAILPIT_URL}/api/v1/send`,
  headers: {},
  body: ({ to, subject, text }) => ({
    From: { Name: 'MediTrack', Email: 'dev@meditrack.local' },
    To: [{ Email: to }],
    Subject: subject,
    Text: text,
  }),
};

const pickProvider = () => {
  if (!env.FRONTEND_URL) return null; // links in emails need it
  if (env.MAILPIT_URL) return mailpit;
  return env.BREVO_API_KEY && env.EMAIL_FROM ? brevo : null;
};
const provider = pickProvider();

export const isEmailConfigured = Boolean(provider);

/** @param {{ to: string, subject: string, text: string }} message */
export const sendEmail = async (message) => {
  if (!provider) throw new Error('Email is not configured');
  const res = await fetch(provider.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...provider.headers },
    body: JSON.stringify(provider.body(message)),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // The response body can repeat the address, so only the status is reported.
  if (!res.ok) throw new Error(`Email provider answered ${res.status}`);
};
