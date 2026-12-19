import mongoose from 'mongoose';
import escapeRegex from '../utils/escapeRegex.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
export const idIn = (ids) => ({ _id: mongoose.trusted({ $in: ids }) });
export const DOCTOR_FIELDS = 'name specialization hospital';

/**
 * One page of a user's reports, from either data model. `query` is a parsed listReportsQuery.
 * `findInText` returns the ids of records whose documents contain the search words.
 */
export const listPage = async (collection, user, query, findInText) => {
  const { category, doctor, profile, tag, from, to, search, sort, page, limit } = query;
  const filter = {};
  if (category) filter.category = category;
  if (doctor) filter.doctor = doctor;
  if (profile) filter.profile = profile;
  if (tag) filter.tags = tag;
  // trusted(): sanitizeFilter would otherwise neutralise these operators.
  if (from || to) {
    filter.reportDate = mongoose.trusted({
      ...(from && { $gte: from }),
      ...(to && { $lt: new Date(to.getTime() + ONE_DAY_MS) }), // the whole last day
    });
  }
  if (search) {
    // Matches part of a word, which a text index can't, and only reads this user's records.
    const contains = () => mongoose.trusted({ $regex: escapeRegex(search), $options: 'i' });
    filter.$or = [{ title: contains() }, { description: contains() }, { tags: contains() }];
    if (findInText) filter.$or.push(idIn(await findInText({ text: contains() })));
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

/** Map of id to title. Ids the user doesn't own are missing from it. */
export const titleMap = (found) => new Map(found.map((r) => [String(r._id), r.title]));
