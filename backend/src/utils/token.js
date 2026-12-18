import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

// Only ids and the token version go in the token — no email or other PII.
export const signToken = (user, session) =>
  jwt.sign({ tv: user.tokenVersion, sid: String(session._id) }, env.JWT_SECRET, {
    subject: String(user._id),
    expiresIn: '15m',
    algorithm: 'HS256',
  });

export const verifyToken = (token) => jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
