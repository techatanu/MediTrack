import { pipeline } from 'node:stream/promises';
import User from '../models/User.js';
import * as profiles from '../repositories/profiles.js';
import { getStoredPage, listShared, titlesOf } from '../repositories/reportsV2.js';
import { audit } from '../services/audit.js';
import * as storage from '../services/fileStorage.js';
import * as shares from '../services/shares.js';
import HttpError from '../utils/httpError.js';
import { parseLegacyFileUrl } from '../utils/legacyFileUrl.js';

const describe = (share) => ({
  id: share._id,
  label: share.label ?? null,
  records: share.records.length,
  healthCard: Boolean(share.healthCard),
  hasPin: Boolean(share.pinHash),
  createdAt: share.createdAt,
  expiresAt: share.expiresAt,
  active: shares.isActive(share),
});

export const createShare = async (req, res) => {
  const { records = [], healthCard } = req.valid.body;
  const user = await User.findById(req.user.id).select('emailVerified');
  if (!user.emailVerified) throw new HttpError(403, 'Confirm your email address before sharing');

  const own = await titlesOf(req.user, records);
  if (own.size !== records.length) throw new HttpError(400, 'Record not found');
  if (healthCard && !(await profiles.get(req.user, 'read', healthCard))) {
    throw new HttpError(400, 'Profile not found');
  }

  const { share, token } = await shares.createShare(req.user, { ...req.valid.body, records });
  await audit(req, 'share.create', { share: share._id });
  res.status(201).json({ data: { ...describe(share), token } });
};

export const listShares = async (req, res) => {
  res.json({ data: (await shares.listShares(req.user)).map(describe) });
};

export const revokeShare = async (req, res) => {
  const { id } = req.valid.params;
  if (!(await shares.revokeShare(req.user, id))) throw new HttpError(404, 'Share not found');
  await audit(req, 'share.revoke', { share: id });
  res.status(204).end();
};

// --- The visitor's side. No login: the link's secret, and its PIN if any, come in the body so
// that they never appear in an address or a log.

const visit = async (req) => {
  const share = await shares.openShare(req.valid.body);
  const viewer = { id: String(share.user), share };
  return { share, viewer };
};

export const openShared = async (req, res) => {
  const { share, viewer } = await visit(req);
  const owner = { id: viewer.id };
  const [records, people] = await Promise.all([listShared(viewer), profiles.list(owner)]);
  await audit(req, 'share.open', { user: share.user, via: 'share', share: share._id });

  const nameOf = new Map(people.map((p) => [String(p._id), p.name]));
  const card = people.find((p) => String(p._id) === String(share.healthCard));
  res.set('Cache-Control', 'no-store');
  res.json({
    data: {
      expiresAt: share.expiresAt,
      // Only what a doctor needs: no account details, tags or ids of other things.
      records: records.map((r) => ({
        id: r._id,
        person: nameOf.get(String(r.profile)) ?? null,
        title: r.title,
        category: r.category,
        reportDate: r.reportDate,
        description: r.description ?? '',
        doctor: r.doctor ? { name: r.doctor.name, specialization: r.doctor.specialization } : null,
        files: r.files,
      })),
      healthCard: card
        ? {
            name: card.name,
            dateOfBirth: card.dateOfBirth,
            bloodGroup: card.bloodGroup,
            allergies: card.allergies,
            conditions: card.conditions,
            medicines: card.medicines,
            emergencyContact: card.emergencyContact,
          }
        : null,
    },
  });
};

// Sends the file itself, never a storage link, which would keep working after a revoke.
export const openSharedFile = async (req, res) => {
  const { share, viewer } = await visit(req);
  const { record, file: fileId } = req.valid.body;
  const page = await getStoredPage(viewer, record, fileId);
  if (!page) throw new HttpError(404, 'File not found');
  const file = page.file ?? parseLegacyFileUrl(page.fileUrl);

  let stream;
  try {
    stream = file && (await storage.openFile(file));
  } catch (err) {
    storage.logStorageError('shared file', err);
  }
  if (!stream) throw new HttpError(502, 'Could not load the file. Please try again.');

  await audit(req, 'share.file', { user: share.user, via: 'share', share: share._id, record });
  res.set({
    'Content-Type': file.mimeType ?? 'application/octet-stream',
    'Content-Disposition': 'inline',
    'Cache-Control': 'no-store',
  });
  await pipeline(stream, res).catch(() => res.destroy()); // the visitor may have closed the page
};
