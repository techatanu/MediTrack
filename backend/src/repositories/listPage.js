import mongoose from 'mongoose';
import escapeRegex from '../utils/escapeRegex.js';

export const DOCTOR_FIELDS = 'name specialization hospital';

/** One page of a user's reports, from either data model. `query` is a parsed listReportsQuery. */
export const listPage = async (collection, user, query) => {
  const { category, doctor, search, sort, page, limit } = query;
  const filter = {};
  if (category) filter.category = category;
  if (doctor) filter.doctor = doctor;
  if (search) {
    // trusted(): sanitizeFilter would otherwise neutralise this operator.
    filter.title = mongoose.trusted({ $regex: escapeRegex(search), $options: 'i' });
  }

  const direction = sort.startsWith('-') ? -1 : 1;
  const [found, total] = await Promise.all([
    collection
      .find(user, filter)
      .populate('doctor', DOCTOR_FIELDS)
      // _id tie-breaker keeps pagination stable when sort values are equal. It runs in the
      // same direction so an index can serve the sort both ways.
      .sort({ [sort.replace(/^-/, '')]: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit),
    collection.count(user, filter),
  ]);
  return { reports: found, total };
};
