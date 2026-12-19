import { MAX_FILE_BYTES } from '../constants/records';

const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_SIDE = 2200; // enough to read small print on an A4 page
const QUALITY = 0.82;
const WORTH_SHRINKING = 500 * 1024;

// Shared and dropped files sometimes arrive without a type.
const typeOf = (file) => {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop().toLowerCase();
  return { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext];
};

/** Makes a photo smaller on the device. Returns the original if that isn't possible or useful. */
const shrink = async (file, type) => {
  if (type === 'application/pdf' || file.size < WORTH_SHRINKING) return file;
  if (typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file); // also applies the camera's rotation
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = 'white'; // JPEG has no transparency
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    return blob && blob.size < file.size ? new File([blob], file.name, { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
};

/** Checks and shrinks a file. Throws an Error with a message for the user. */
export const prepareFile = async (file) => {
  const type = typeOf(file);
  if (!ALLOWED.includes(type)) throw new Error('Only PDF, JPG, PNG or WEBP files are allowed');
  const ready = await shrink(file, type);
  if (ready.size > MAX_FILE_BYTES) throw new Error('This file is over 10 MB');
  if (ready.size === 0) throw new Error('This file is empty');
  return ready.type ? ready : new File([ready], file.name, { type });
};

export const sha256 = async (file) => {
  if (!globalThis.crypto?.subtle) return undefined; // only on https and localhost
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
};

/** A readable title from a file name: "blood_test-mar.pdf" -> "blood test mar" */
export const titleFromName = (name) => {
  const title = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return title.slice(0, 200) || 'Untitled';
};

/** Offers a Blob to the user as a download. */
export const saveBlob = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
