import axios from 'axios';
import api from '../utils/api';
import { sha256 } from '../utils/files';

const ATTEMPTS = 3;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Sends a file straight to storage. A dropped connection is retried; a refusal isn't.
const sendToStorage = async (target, file, onProgress) => {
  for (let attempt = 1; ; attempt += 1) {
    const form = new FormData();
    Object.entries(target.fields).forEach(([key, value]) => form.append(key, value));
    form.append('file', file);
    try {
      // Plain axios, not `api`: storage must never be sent our access token.
      await axios.post(target.url, form, {
        onUploadProgress: ({ loaded, total }) => total && onProgress(Math.round((loaded / total) * 100)),
      });
      return;
    } catch (err) {
      const refused = err.response && err.response.status < 500;
      if (refused || attempt === ATTEMPTS) throw err;
      await wait(1000 * attempt);
    }
  }
};

/**
 * Uploads one file and returns { id, duplicateOf }. The id goes in `uploads` when the
 * record is created.
 */
export const uploadFile = async (file, onProgress = () => {}) => {
  const details = { mimeType: file.type, bytes: file.size, sha256: await sha256(file) };
  const [target] = (await api.post('/uploads', { files: [details] })).data.data;
  await sendToStorage(target, file, onProgress);
  return { id: target.id, duplicateOf: target.duplicateOf };
};
