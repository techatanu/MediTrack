import { MongoBinary } from 'mongodb-memory-server';

const ATTEMPTS = 3;

// Fetch the MongoDB binary once, before any test file starts. If the download during
// `npm ci` failed (it only warns), every suite would otherwise download it at the same
// time inside Jest's 5 s hook timeout, and fail. A retry resumes a partial download.
export default async () => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await MongoBinary.getPath();
      return;
    } catch (err) {
      if (attempt === ATTEMPTS) throw err;
      console.warn(`MongoDB binary download failed (attempt ${attempt}/${ATTEMPTS}): ${err.message}`);
    }
  }
};
