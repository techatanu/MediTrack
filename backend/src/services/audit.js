import { createHmac } from 'node:crypto';
import { env } from '../config/env.js';
import AuditEvent from '../models/AuditEvent.js';

// Keyed, or the small number of possible IPv4 addresses could simply all be tried.
const hashIp = (ip) =>
  createHmac('sha256', `audit-ip:${env.JWT_SECRET}`).update(String(ip)).digest('hex').slice(0, 32);

/**
 * Records an event in the owner's access history. Callers wait for it: if it can't be
 * recorded, the request fails rather than showing a record with no trace.
 */
export const audit = (req, action, { user = req.user?.id, via = 'owner', record, share } = {}) =>
  AuditEvent.create({
    user,
    via,
    action,
    record,
    share,
    userAgent: req.get('User-Agent')?.slice(0, 300),
    ipHash: hashIp(req.ip),
  });

export const HISTORY_PAGE = 50;

export const accessHistory = async (user, page) => {
  const own = { user: user.id };
  const [events, total] = await Promise.all([
    AuditEvent.find(own)
      .sort({ at: -1, _id: -1 })
      .skip((page - 1) * HISTORY_PAGE)
      .limit(HISTORY_PAGE)
      .lean(),
    AuditEvent.countDocuments(own),
  ]);
  return { events, total };
};
