import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '../config/redis.js';

const message = { error: { message: 'Too many attempts. Please try again in a few minutes.' } };
const limiter = (name, options) =>
  rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message,
    // Counted in Redis if there is one, so the limits hold across servers and restarts.
    ...(redis && {
      store: new RedisStore({
        prefix: `limit:${name}:`,
        sendCommand: (...args) => redis.call(...args),
      }),
      passOnStoreError: true, // Redis being down must not lock everyone out
    }),
    ...options,
  });

// The two limits per IP are generous because users arriving through Vercel's /api rewrite
// can share an IP. Guessing one account's password is stopped by services/loginThrottle.js;
// this slows trying one password on many accounts. Only failed logins count.
export const loginLimiter = limiter('login', {
  windowMs: 15 * 60 * 1000,
  limit: 50,
  skipSuccessfulRequests: true,
});

export const signupLimiter = limiter('signup', {
  windowMs: 60 * 60 * 1000,
  limit: 30,
});

// For authenticated endpoints that check the current password; keyed per user, not per IP.
export const passwordCheckLimiter = limiter('passwordCheck', {
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.user.id,
});

export const forgotPasswordLimiter = limiter('forgotPassword', {
  windowMs: 60 * 60 * 1000,
  limit: 30,
});

export const resendEmailLimiter = limiter('resendEmail', {
  windowMs: 60 * 60 * 1000,
  limit: 3,
  keyGenerator: (req) => req.user.id,
});

// Far more than anyone does by hand, but it stops a script or a stolen session from copying
// everything quickly. Applied in auth.js, to every route that needs a login.
export const userLimiter = limiter('user', {
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  keyGenerator: (req) => req.user.id,
});

export const uploadLimiter = limiter('upload', {
  windowMs: 60 * 60 * 1000,
  limit: 300,
  keyGenerator: (req) => req.user.id,
});

export const fileLinkLimiter = limiter('fileLink', {
  windowMs: 15 * 60 * 1000,
  limit: 300,
  keyGenerator: (req) => req.user.id,
});

export const exportLimiter = limiter('export', {
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => req.user.id,
});

// Share links have 256 random bits, so this is about load, not guessing. Per IP, and one
// clinic or Vercel can be many people behind one IP.
export const sharedLimiter = limiter('shared', {
  windowMs: 15 * 60 * 1000,
  limit: 600,
});

export const clientErrorLimiter = limiter('clientError', {
  windowMs: 15 * 60 * 1000,
  limit: 60,
});
