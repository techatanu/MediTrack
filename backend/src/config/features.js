import { env } from './env.js';

// Sent when someone signs in, so the app only shows what this server supports.
export const features = {
  // Family profiles, several files per record, all record types, tags and follow-up dates.
  records: env.DATA_MODEL === 'v2',
  // Consent, access history, export and account deletion.
  privacy: true,
};
