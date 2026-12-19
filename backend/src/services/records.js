import * as reports from '../repositories/reports.js';
import HttpError from '../utils/httpError.js';
import { parseLegacyFileUrl } from '../utils/legacyFileUrl.js';
import { deleteFile, logStorageError } from './fileStorage.js';

/** Deletes a report and its files. @returns {Promise<boolean>} false if there is no such report */
export const deleteReportWithFiles = async (user, id) => {
  const files = await reports.getStoredFiles(user, 'delete', id);
  if (!files) return false;

  // Delete the files first: if storage fails the report is kept, so the user can retry
  // instead of leaving an orphaned health document behind. Deleting twice is harmless.
  for (const { file, fileUrl } of files) {
    const storedFile = file || parseLegacyFileUrl(fileUrl);
    if (!storedFile) continue;
    try {
      await deleteFile(storedFile);
    } catch (err) {
      logStorageError('delete', err);
      throw new HttpError(502, 'Could not delete the file. Please try again.');
    }
  }

  await reports.remove(user, id);
  return true;
};
