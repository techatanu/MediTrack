import { rateLimit } from 'express-rate-limit';

const message = { error: { message: 'Too many attempts. Please try again in a few minutes.' } };
const common = { standardHeaders: 'draft-8', legacyHeaders: false, message };

// The two limits per IP are generous because users arriving through Vercel's /api rewrite
// can share an IP. Guessing one account's password is stopped by services/loginThrottle.js;
// this slows trying one password on many accounts. Only failed logins count.
export const loginLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 50,
  skipSuccessfulRequests: true,
});

export const signupLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: 30,
});

// For authenticated endpoints that check the current password; keyed per user, not per IP.
export const passwordCheckLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.user.id,
});

export const forgotPasswordLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: 30,
});

export const resendEmailLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: 3,
  keyGenerator: (req) => req.user.id,
});

// Far more than anyone does by hand, but it stops a script or a stolen session from copying
// everything quickly. Applied in auth.js, to every route that needs a login.
export const userLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  keyGenerator: (req) => req.user.id,
});

export const uploadLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: 300,
  keyGenerator: (req) => req.user.id,
});

export const fileLinkLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 300,
  keyGenerator: (req) => req.user.id,
});

export const exportLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => req.user.id,
});

// Share links have 256 random bits, so this is about load, not guessing. Per IP, and one
// clinic or Vercel can be many people behind one IP.
export const sharedLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 600,
});
