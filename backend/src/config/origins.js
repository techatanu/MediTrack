import { env } from './env.js';

const allowedOrigins = new Set(['http://localhost:5173', env.FRONTEND_URL].filter(Boolean));
const previewOrigin = new RegExp(env.CORS_PREVIEW_ORIGIN_REGEX);

export const isAllowedOrigin = (origin) => allowedOrigins.has(origin) || previewOrigin.test(origin);
