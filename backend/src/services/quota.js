import mongoose from 'mongoose';
import { env } from '../config/env.js';
import File from '../models/File.js';
import Upload from '../models/Upload.js';
import HttpError from '../utils/httpError.js';

const sum = async (Model, match, field) => {
  const [row] = await Model.aggregate([
    { $match: match },
    { $group: { _id: null, bytes: { $sum: field } } },
  ]);
  return row?.bytes ?? 0;
};

/** Bytes used and allowed. Counts files on their way, so many uploads at once can't pass it. */
export const storageUse = async (userId) => {
  const user = new mongoose.Types.ObjectId(String(userId)); // aggregate() doesn't cast
  const [saved, onTheWay] = await Promise.all([
    sum(File, { user }, '$stored.bytes'),
    sum(Upload, { user }, '$bytes'),
  ]);
  return { used: saved + onTheWay, limit: env.STORAGE_QUOTA_MB * 1024 * 1024 };
};

export const assertRoomFor = async (userId, bytes) => {
  const { used, limit } = await storageUse(userId);
  if (used + bytes > limit) {
    throw new HttpError(
      413,
      `You have used your ${env.STORAGE_QUOTA_MB} MB of storage. Delete some records to make room.`
    );
  }
};
