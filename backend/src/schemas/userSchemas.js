import { z } from 'zod';
import { PRIVACY_VERSION } from '../constants/privacy.js';
import { optionalField } from './common.js';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter a valid email address'));

// bcrypt ignores everything past 72 bytes, so reject longer passwords instead of silently truncating.
const newPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine((p) => Buffer.byteLength(p, 'utf8') <= 72, 'Password must be at most 72 bytes');

// Existing accounts may predate the length rules, so login only checks presence.
const existingPassword = z.string().min(1, 'Password is required').max(1024);

// A 6-digit authenticator code or a recovery code.
const twoFactorCode = z.string().trim().min(1, 'Enter a code').max(60);

const firstName = z.string().trim().min(1, 'First name is required').max(50);
const lastName = z.string().trim().max(50);

// Agreeing to an older notice than the current one doesn't count.
const privacyVersion = z.literal(PRIVACY_VERSION, 'Please read and accept the privacy notice');

export const signupSchema = z.object({
  email,
  password: newPassword,
  firstName,
  lastName: optionalField(lastName),
  privacyVersion,
});

export const remindersSchema = z.object({ enabled: z.boolean() });
export const consentSchema = z.object({ privacyVersion });

// For exporting or deleting everything: proves it is still the owner at the keyboard.
export const confirmIdentitySchema = z.object({
  currentPassword: existingPassword,
  code: optionalField(twoFactorCode), // needed with two-step login on
});

export const loginSchema = z.object({
  email,
  password: existingPassword,
  code: optionalField(twoFactorCode), // only for accounts with two-step login on
});

export const twoFactorSetupSchema = z.object({ currentPassword: existingPassword });
export const twoFactorEnableSchema = z.object({ code: twoFactorCode });
export const twoFactorDisableSchema = z.object({
  currentPassword: existingPassword,
  code: twoFactorCode,
});

export const updateProfileSchema = z.object({
  firstName: firstName.optional(),
  lastName: lastName.optional(),
  email: email.optional(),
  currentPassword: optionalField(existingPassword),
  dateOfBirth: optionalField(
    z.coerce
      .date()
      .min(new Date('1900-01-01'), 'Enter a valid date of birth')
      .refine((d) => d <= new Date(), 'Date of birth cannot be in the future')
  ),
  gender: optionalField(z.enum(['Male', 'Female', 'Other'])),
  bloodGroup: optionalField(z.enum(BLOOD_GROUPS)),
  height: optionalField(z.coerce.number().positive().max(300, 'Height must be in cm')),
  weight: optionalField(z.coerce.number().positive().max(700, 'Weight must be in kg')),
});

const emailToken = z.string().regex(/^[\w-]{43}$/, 'This link is not valid');

export const verifyEmailSchema = z.object({ token: emailToken });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: emailToken, newPassword });

export const changePasswordSchema = z
  .object({
    currentPassword: existingPassword,
    newPassword,
  })
  .refine((b) => b.newPassword !== b.currentPassword, {
    message: 'New password must be different from the current one',
    path: ['newPassword'],
  });
