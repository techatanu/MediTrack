import { z } from 'zod';
import { objectId, optionalField } from './common.js';

const pin = z.string().regex(/^\d{4,8}$/, 'Use a PIN of 4 to 8 digits');

export const createShareSchema = z
  .object({
    records: z
      .array(objectId('Invalid record id'))
      .max(50, 'Share up to 50 records at a time')
      .transform((ids) => [...new Set(ids)])
      .default([]),
    healthCard: optionalField(objectId('Invalid profile id')), // the profile whose card to include
    hours: z.union([z.literal(1), z.literal(24), z.literal(72), z.literal(168)], 'Choose how long the link works'),
    pin: optionalField(pin),
    label: optionalField(z.string().trim().max(100)),
  })
  .refine((s) => s.records.length || s.healthCard, { message: 'Choose something to share', path: ['records'] });

const visitor = {
  token: z.string().regex(/^[\w-]{43}$/, 'This link is not valid'),
  pin: optionalField(z.string().max(8)),
};
export const openSharedSchema = z.object(visitor);
export const openSharedFileSchema = z.object({ ...visitor, record: objectId(), file: objectId() });
