import { z } from 'zod';
import { MAX_LABS, MAX_MEDICINES } from '../constants/findings.js';
import { objectId, optionalField } from './common.js';

const text = (max) => optionalField(z.string().trim().max(max));
const number = optionalField(z.number().min(0).max(10_000_000));
const page = optionalField(z.number().int().min(1).max(1000));

export const findingsSchema = z.object({
  labs: z
    .array(
      z
        .object({
          test: z.string().trim().min(1, 'Enter the name of the test').max(80),
          value: z.number('Enter the result as a number').min(0).max(10_000_000),
          unit: text(30),
          low: number,
          high: number,
          page,
        })
        .refine((l) => l.low === undefined || l.high === undefined || l.low <= l.high, {
          message: 'The lowest normal value is above the highest',
          path: ['low'],
        })
    )
    .max(MAX_LABS),
  medicines: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Enter the name of the medicine').max(100),
        strength: text(40),
        frequency: text(60),
        duration: text(40),
        page,
      })
    )
    .max(MAX_MEDICINES),
});

export const summaryQuery = z.object({ profile: objectId('Invalid profile id') });
