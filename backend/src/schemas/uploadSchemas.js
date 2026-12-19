import { z } from 'zod';
import { MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from '../constants/records.js';
import { FILE_TYPES, UNSUPPORTED_FILE_MESSAGE } from '../utils/fileType.js';

// What the browser says about each file. The file itself is checked when it is saved.
export const startUploadsSchema = z.object({
  files: z
    .array(
      z.object({
        mimeType: z.enum(FILE_TYPES.map((t) => t.mimeType), UNSUPPORTED_FILE_MESSAGE),
        bytes: z.number().int().positive().max(MAX_FILE_BYTES, 'File is too large (max 10 MB)'),
        sha256: z.string().regex(/^[a-f\d]{64}$/).optional(), // to point out duplicates
      })
    )
    .min(1)
    .max(MAX_FILES_PER_UPLOAD, `Up to ${MAX_FILES_PER_UPLOAD} files at a time`),
});
