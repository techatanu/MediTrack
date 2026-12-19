import mongoose from 'mongoose';
import User from '../models/User.js';
import { userLimiter } from './rateLimit.js';
import HttpError from '../utils/httpError.js';
import { verifyToken } from '../utils/token.js';
import { isSessionActive } from '../services/sessions.js';

const auth = async (req, res, next) => {
  const [scheme, token] = (req.get('Authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Authentication required');
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }

  // Two lookups by _id per request: rejects tokens of deleted users, tokens issued before
  // the last password change, and tokens of sessions that were logged out.
  const { sub, sid, tv } = payload;
  const validIds = sub && sid && mongoose.isValidObjectId(sub) && mongoose.isValidObjectId(sid);
  const [user, active] = validIds
    ? await Promise.all([
        User.findById(sub).select('tokenVersion').lean(),
        isSessionActive(sid, sub),
      ])
    : [];
  if (!user || !active || user.tokenVersion !== tv) {
    throw new HttpError(401, 'Session expired. Please log in again.');
  }

  req.user = { id: String(user._id), sessionId: sid };
  return userLimiter(req, res, next);
};

export default auth;
