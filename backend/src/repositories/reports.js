import mongoose from 'mongoose';
import Report from '../models/Report.js';
import escapeRegex from '../utils/escapeRegex.js';
import { ownedCollection } from './owned.js';

const DOCTOR_FIELDS = 'name specialization hospital';
const reports = ownedCollection(Report);

export const list = async (user, { category, doctor, search, sort, page, limit }) => {
  const filter = {};
  if (category) filter.category = category;
  if (doctor) filter.doctor = doctor;
  if (search) {
    // trusted(): sanitizeFilter would otherwise neutralise this operator.
    filter.title = mongoose.trusted({ $regex: escapeRegex(search), $options: 'i' });
  }

  const direction = sort.startsWith('-') ? -1 : 1;
  const [found, total] = await Promise.all([
    reports
      .find(user, filter)
      .populate('doctor', DOCTOR_FIELDS)
      // _id tie-breaker keeps pagination stable when sort values are equal. It runs in the
      // same direction so an index can serve the sort both ways.
      .sort({ [sort.replace(/^-/, '')]: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit),
    reports.count(user, filter),
  ]);
  return { reports: found, total };
};

export const get = async (user, id) =>
  (await reports.findById(user, 'read', id))?.populate('doctor', DOCTOR_FIELDS) ?? null;

/** Where the report's file is kept: { file, fileUrl }, or null if there is no such report. */
export const getStoredFile = async (user, action, id) => {
  const report = await reports.findById(user, action, id);
  return report && { file: report.file, fileUrl: report.fileUrl };
};

export const create = async (user, fields) =>
  (await reports.create(user, fields)).populate('doctor', DOCTOR_FIELDS);

export const update = (user, id, fields) =>
  reports.update(user, id, fields).populate('doctor', DOCTOR_FIELDS);

export const { remove } = reports;

export const unlinkDoctor = (user, doctorId) =>
  reports.updateMany(user, { doctor: doctorId }, { $unset: { doctor: 1 } });
