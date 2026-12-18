import { env } from '../config/env.js';

export const REFRESH_COOKIE = 'refreshToken';

const options = {
  httpOnly: true, // page scripts can't read it
  secure: env.NODE_ENV !== 'development', // local development runs on plain http
  sameSite: 'strict',
  path: '/api/users', // not sent with every request, only to the auth routes
};

export const setRefreshCookie = (res, token, expires) =>
  res.cookie(REFRESH_COOKIE, token, { ...options, expires });

export const clearRefreshCookie = (res) => res.clearCookie(REFRESH_COOKIE, options);
