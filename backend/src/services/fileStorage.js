import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import cloudinary from '../config/cloudinary.js';
import { env } from '../config/env.js';
import { errorInfo, logger } from '../utils/logger.js';
import * as local from './localStorage.js';

const FOLDER = 'meditrack_reports';
// 'authenticated' assets are not reachable by their plain URL; access needs a signed URL.
const PRIVATE_TYPE = 'authenticated';
export const SIGNED_URL_TTL_SECONDS = 5 * 60;
const UPLOAD_TTL_SECONDS = 60 * 60;
const TIMEOUT_MS = 30 * 1000;

// Stored-file descriptor (saved on Report.file):
//   { publicId, resourceType, deliveryType, format, mimeType, bytes }

export const uploadFile = (buffer, { format, mimeType }) => {
  if (env.STORAGE_DIR) return local.uploadFile(buffer, { format, mimeType });
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder: FOLDER, type: PRIVATE_TYPE, resource_type: 'image', timeout: TIMEOUT_MS }, (err, result) => {
        if (err) return reject(err);
        resolve({
          publicId: result.public_id,
          resourceType: result.resource_type,
          deliveryType: result.type,
          format: result.format || format,
          mimeType,
          bytes: result.bytes,
        });
      })
      .end(buffer);
  });
};

/**
 * Where and how a browser can upload one file itself: POST a form with these fields, then
 * the file as "file". The signature covers the id and types, so it can't be used for others.
 */
export const createUploadTarget = (publicId) => {
  if (env.STORAGE_DIR) return local.createUploadTarget(publicId, UPLOAD_TTL_SECONDS);
  const params = {
    public_id: publicId,
    type: PRIVATE_TYPE,
    allowed_formats: 'pdf,jpg,png,webp',
    overwrite: 'false',
    timestamp: Math.floor(Date.now() / 1000), // Cloudinary accepts it for one hour
  };
  const { api_secret: secret, api_key: apiKey, cloud_name: cloud } = cloudinary.config();
  return {
    url: `https://api.cloudinary.com/v1_1/${cloud}/image/upload`,
    fields: { ...params, api_key: apiKey, signature: cloudinary.utils.api_sign_request(params, secret) },
  };
};

export const newPublicId = () => `${FOLDER}/${randomUUID()}`;

/** The descriptor of a file uploaded through createUploadTarget, once its type is known. */
export const describeUpload = (publicId, details) =>
  env.STORAGE_DIR
    ? local.describe(publicId, details)
    : { publicId, resourceType: 'image', deliveryType: PRIVATE_TYPE, ...details };

/** The file's contents as a stream, or null if it isn't there. */
export const openFile = async (file) => {
  if (env.STORAGE_DIR) return local.openFile(file);
  const response = await fetch(getSignedUrl(file).url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Cloudinary download returned ${response.status}`);
  return Readable.fromWeb(response.body);
};

// A time-limited, signed link through Cloudinary's download API.
export const getSignedUrl = (file) => {
  const expiresAt = Math.floor(Date.now() / 1000) + SIGNED_URL_TTL_SECONDS;
  if (env.STORAGE_DIR) {
    return {
      url: local.signedUrl(file, SIGNED_URL_TTL_SECONDS),
      expiresAt: new Date(expiresAt * 1000),
    };
  }
  const url = cloudinary.utils.private_download_url(file.publicId, file.format, {
    resource_type: file.resourceType,
    type: file.deliveryType,
    expires_at: expiresAt,
  });
  return { url, expiresAt: new Date(expiresAt * 1000) };
};

export const deleteFile = async (file) => {
  if (env.STORAGE_DIR) return local.deleteFile(file);
  const { result } = await cloudinary.uploader.destroy(file.publicId, {
    resource_type: file.resourceType,
    type: file.deliveryType,
    invalidate: true,
    timeout: TIMEOUT_MS,
  });
  if (result !== 'ok' && result !== 'not found') {
    throw new Error(`Cloudinary destroy returned "${result}"`);
  }
};

// Moves a legacy public upload to private storage in place (same public id).
export const makeFilePrivate = async (file) => {
  const result = await cloudinary.uploader.rename(file.publicId, file.publicId, {
    resource_type: file.resourceType,
    type: file.deliveryType,
    to_type: PRIVATE_TYPE,
    invalidate: true,
  });
  return { ...file, deliveryType: result.type, bytes: result.bytes };
};

// Logs only the operation and error class — Cloudinary errors can echo request details.
export const logStorageError = (operation, err) => {
  logger.error({ operation, ...errorInfo(err) }, 'Storage failed');
};
