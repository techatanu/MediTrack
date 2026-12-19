import { z } from 'zod';

// Forms send '' for untouched optional fields; treat '' and null as "not provided".
export const optionalField = (schema) =>
  z.preprocess((v) => (v === '' || v === null ? undefined : v), schema.optional());

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** A date that has already happened. `what` names it in messages. */
export const pastDate = (what) =>
  z.coerce
    .date(`Enter a valid ${what}`)
    .min(new Date('1900-01-01'), `Enter a valid ${what}`)
    // One day of slack for timezone differences between browser and server.
    .refine((d) => d.getTime() <= Date.now() + ONE_DAY_MS, `The ${what} cannot be in the future`);

export const objectId = (message = 'Invalid id') => z.string().regex(/^[a-f\d]{24}$/i, message);

export const idParams = z.object({ id: objectId() });

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
