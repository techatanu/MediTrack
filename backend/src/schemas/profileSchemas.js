import { z } from 'zod';
import { optionalField, pastDate } from './common.js';
import { BLOOD_GROUPS } from './userSchemas.js';

const name = z.string().trim().min(1, 'Name is required').max(100);
// 'self' exists from the start and can't be added, or given to someone else.
const relationship = z.enum(['parent', 'spouse', 'child', 'sibling', 'other'], 'Choose a relationship');
const dateOfBirth = pastDate('date of birth');
const gender = z.enum(['Male', 'Female', 'Other']);
const bloodGroup = z.enum(BLOOD_GROUPS);
const items = z.array(z.string().trim().min(1).max(100)).max(30, 'Use up to 30 entries');
const emergencyContact = z.object({
  name: z.string().trim().min(1, 'Contact name is required').max(100),
  phone: z
    .string()
    .trim()
    .min(3, 'Contact phone is required')
    .max(30)
    .regex(/^[0-9+()\-.\s]*$/, 'Phone may only contain digits, spaces and + ( ) - .'),
});

const healthCard = {
  allergies: items.optional(),
  conditions: items.optional(),
  medicines: items.optional(),
};

const guardianConsent = z.boolean().optional(); // needed for anyone under 18

export const createProfileSchema = z.object({
  name,
  relationship,
  guardianConsent,
  dateOfBirth: optionalField(dateOfBirth),
  gender: optionalField(gender),
  bloodGroup: optionalField(bloodGroup),
  ...healthCard,
  emergencyContact: optionalField(emergencyContact),
});

// null clears a field.
export const updateProfileSchema = z.object({
  name: name.optional(),
  relationship: relationship.optional(),
  guardianConsent,
  dateOfBirth: dateOfBirth.nullable().optional(),
  gender: gender.nullable().optional(),
  bloodGroup: bloodGroup.nullable().optional(),
  ...healthCard,
  emergencyContact: emergencyContact.nullable().optional(),
});
