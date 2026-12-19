import { z } from 'zod';
import { env } from '../config/env.js';
import { MAX_FILES_PER_UPLOAD, RECORD_TYPES } from '../constants/records.js';
import { objectId, optionalField, pastDate } from './common.js';

export const REPORT_SORTS = ['reportDate', 'createdAt', 'title'];
export const MAX_PAGE_SIZE = 50;

const title = z.string().trim().min(1, 'Title is required').max(200);
const description = z.string().trim().max(5000);
const isV2 = env.DATA_MODEL === 'v2';
const types = isV2 ? RECORD_TYPES : ['Lab', 'Prescription'];
const category = z.enum(types, `Category must be one of: ${types.join(', ')}`);
const reportDate = pastDate('report date');
const doctor = objectId('Invalid doctor id');
const profile = objectId('Invalid profile id');
const tag = z.string().trim().toLowerCase().min(1).max(30, 'Tags can have up to 30 characters');
const tags = z
  .array(tag)
  .transform((list) => [...new Set(list)])
  .refine((list) => list.length <= 10, 'Use up to 10 tags');
const followUpDate = z.coerce.date('Enter a valid follow-up date');
const anyDate = z.coerce.date('Enter a valid date');

// Multipart bodies arrive as strings, so everything here must accept string input.
export const createReportSchema = z.object({
  title,
  description: optionalField(description),
  category,
  reportDate,
  doctor: optionalField(doctor),
  ...(isV2 && {
    profile: optionalField(profile), // left out: the account holder
    tags: tags.optional(),
    followUpDate: optionalField(followUpDate),
    // Files already sent to storage, in page order; see services/uploads.js.
    uploads: z.array(objectId('Invalid upload id')).max(MAX_FILES_PER_UPLOAD).optional(),
  }),
});

export const updateReportSchema = z.object({
  title: title.optional(),
  description: description.optional(),
  category: category.optional(),
  reportDate: reportDate.optional(),
  // '' or null unlinks the doctor.
  doctor: z.preprocess((v) => (v === '' ? null : v), doctor.nullable().optional()),
  ...(isV2 && {
    profile: profile.optional(),
    tags: tags.optional(),
    followUpDate: followUpDate.nullable().optional(),
  }),
});

export const listReportsQuery = z.object({
  category: category.optional(),
  doctor: doctor.optional(),
  from: anyDate.optional(),
  to: anyDate.optional(),
  ...(isV2 && { profile: profile.optional(), tag: tag.optional() }),
  search: z.string().trim().max(100).optional(),
  sort: z
    .enum(REPORT_SORTS.flatMap((field) => [field, `-${field}`]), `Sort must be one of: ${REPORT_SORTS.join(', ')} (prefix - for descending)`)
    .default('-createdAt'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce
    .number()
    .int()
    .default(10)
    .transform((n) => Math.min(MAX_PAGE_SIZE, Math.max(1, n))),
});
