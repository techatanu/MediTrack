import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const required = z.string().trim().min(1, 'is missing');

const NEW_SECRET = `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`;

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().positive().default(5050),
  // Number of reverse proxies in front of the app (Render has one). Needed so rate
  // limiting sees the client's IP rather than the proxy's.
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  MONGO_URI: required,
  JWT_SECRET: required.min(32, `must be at least 32 characters. Generate one with: ${NEW_SECRET}`),
  CLOUDINARY_CLOUD_NAME: required,
  CLOUDINARY_API_KEY: required,
  CLOUDINARY_API_SECRET: required,
  // v2 stores records, files and family profiles separately. See docs/architecture.md before
  // switching: the first start copies the old reports, and there is no switching back.
  DATA_MODEL: z.enum(['v1', 'v2']).default('v1'),
  // Development and tests only: keep files in this folder instead of Cloudinary.
  STORAGE_DIR: z.string().optional(),
  STORAGE_QUOTA_MB: z.coerce.number().positive().default(500), // per account
  // A ClamAV server that checks every file before it can be opened. Off if not set.
  CLAMAV_HOST: z.string().trim().optional(),
  CLAMAV_PORT: z.coerce.number().int().positive().default(3310),
  // Keeps background jobs and rate-limit counters across restarts and servers.
  REDIS_URL: z.string().trim().optional(),
  // false: src/worker.js runs the background jobs instead of the API.
  RUN_JOBS: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  SENTRY_DSN: z.url().optional(), // error reports, without any user data
  FRONTEND_URL: z.url().optional(),
  // Email. Without these the app runs, but can't verify addresses or reset passwords.
  BREVO_API_KEY: z.string().trim().optional(),
  EMAIL_FROM: z.string().trim().optional(),
  MAILPIT_URL: z.string().trim().optional(), // local fake inbox, used instead of Brevo
  // Vercel preview deployments; anchored so look-alike hosts don't match.
  CORS_PREVIEW_ORIGIN_REGEX: z
    .string()
    .default('^https://medi-track-[a-z0-9-]+\\.vercel\\.app$')
    .refine((pattern) => {
      try {
        new RegExp(pattern);
        return true;
      } catch {
        return false;
      }
    }, 'must be a valid regular expression'),
}).refine((e) => !(e.STORAGE_DIR && e.NODE_ENV === 'production'), {
  path: ['STORAGE_DIR'],
  message: 'is for development only: hosted disks are wiped on every deploy',
});

// Returns error messages naming the variable only — never its value, since these are secrets.
export const parseEnv = (source) => {
  // "FRONTEND_URL=" in a .env file means not set.
  const filled = Object.fromEntries(
    Object.entries(source).filter(([, value]) => String(value ?? '').trim() !== '')
  );
  const result = envSchema.safeParse(filled);
  if (result.success) return { ok: true, env: Object.freeze(result.data) };

  const errors = result.error.issues.map((issue) => {
    const key = issue.path[0];
    const message = key in filled ? issue.message : 'is missing';
    return `${key} ${message}`;
  });
  return { ok: false, errors };
};

const result = parseEnv(process.env);

if (!result.ok) {
  console.error(
    'Invalid environment configuration:\n' +
      result.errors.map((e) => `  - ${e}`).join('\n') +
      '\nThe server did not start. Set these where it runs (on Render: the Environment tab). ' +
      'backend/.env.example describes each one.'
  );
  process.exit(1);
}

export const env = result.env;
