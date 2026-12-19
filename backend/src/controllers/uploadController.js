import { removeStaleUploads, startUploads } from '../services/uploads.js';

export const createUploads = async (req, res) => {
  // Also clears this user's own abandoned uploads, so none are left if nothing else runs.
  await removeStaleUploads({ user: req.user.id });
  res.status(201).json({ data: await startUploads(req.user, req.valid.body.files) });
};
