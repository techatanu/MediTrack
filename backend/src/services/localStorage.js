// Keeps files in a local folder instead of Cloudinary, for development and tests, so the
// whole upload flow works without an account. Selected by STORAGE_DIR; never in production.
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const pathOf = (publicId) => path.join(env.STORAGE_DIR, path.basename(publicId));

// The audience keeps these links apart from each other and from login tokens.
const link = (purpose, data, seconds) => {
  const token = jwt.sign(data, env.JWT_SECRET, { audience: `file:${purpose}`, expiresIn: seconds });
  return `/api/local-files/${token}`; // the dev server forwards /api, as Vercel does
};
export const readLink = (purpose, token) =>
  jwt.verify(token, env.JWT_SECRET, { audience: `file:${purpose}`, algorithms: ['HS256'] });

export const save = async (publicId, buffer) => {
  await mkdir(env.STORAGE_DIR, { recursive: true });
  await writeFile(pathOf(publicId), buffer);
};

export const uploadFile = async (buffer, { format, mimeType }) => {
  const publicId = randomUUID();
  await save(publicId, buffer);
  return describe(publicId, { format, mimeType, bytes: buffer.length });
};

export const describe = (publicId, { format, mimeType, bytes }) => ({
  publicId, resourceType: 'image', deliveryType: 'local', format, mimeType, bytes,
});

export const createUploadTarget = (publicId, seconds) => ({
  url: link('write', { publicId }, seconds),
  fields: {},
});

export const openFile = async ({ publicId }) => {
  try {
    await access(pathOf(publicId));
  } catch {
    return null;
  }
  return createReadStream(pathOf(publicId));
};

export const signedUrl = ({ publicId, mimeType }, seconds) =>
  link('read', { publicId, mimeType }, seconds);

export const deleteFile = ({ publicId }) => rm(pathOf(publicId), { force: true });
