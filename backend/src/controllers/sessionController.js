import { features } from '../config/features.js';
import HttpError from '../utils/httpError.js';
import { signToken } from '../utils/token.js';
import { REFRESH_COOKIE, clearRefreshCookie, setRefreshCookie } from '../utils/refreshCookie.js';
import * as sessions from '../services/sessions.js';

export const refresh = async (req, res) => {
  const result = await sessions.refreshSession(req.cookies[REFRESH_COOKIE]);
  if (!result) {
    clearRefreshCookie(res);
    throw new HttpError(401, 'Session expired. Please log in again.');
  }

  const { user, session, refreshToken } = result;
  if (refreshToken) setRefreshCookie(res, refreshToken, session.expiresAt);
  res.json({ data: { user: user.toProfile(), token: signToken(user, session), features } });
};

// Needs only the cookie, so it works after the access token has expired.
export const logout = async (req, res) => {
  await sessions.endSessionByToken(req.cookies[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  res.status(204).end();
};

export const listSessions = async (req, res) => {
  const found = await sessions.listSessions(req.user.id);
  res.json({
    data: found.map((s) => ({
      id: s._id,
      userAgent: s.userAgent ?? null,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      current: String(s._id) === req.user.sessionId,
    })),
  });
};

export const endSession = async (req, res) => {
  const { id } = req.valid.params;
  if (!(await sessions.endSession(id, req.user.id))) throw new HttpError(404, 'Session not found');
  res.status(204).end();
};

export const endAllSessions = async (req, res) => {
  await sessions.endAllSessions(req.user.id);
  clearRefreshCookie(res);
  res.status(204).end();
};
