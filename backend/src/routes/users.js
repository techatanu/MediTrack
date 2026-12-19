import express from 'express';
import auth from '../middleware/auth.js';
import trustedOrigin from '../middleware/trustedOrigin.js';
import validate from '../middleware/validate.js';
import {
  loginLimiter,
  signupLimiter,
  exportLimiter,
  passwordCheckLimiter,
  forgotPasswordLimiter,
  resendEmailLimiter,
} from '../middleware/rateLimit.js';
import { signup, login, changePassword } from '../controllers/authController.js';
import {
  refresh,
  logout,
  listSessions,
  endSession,
  endAllSessions,
} from '../controllers/sessionController.js';
import {
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
} from '../controllers/emailController.js';
import * as account from '../controllers/accountController.js';
import * as twoFactor from '../controllers/twoFactorController.js';
import { getProfile, updateProfile } from '../controllers/profileController.js';
import { idParams, pageQuery } from '../schemas/common.js';
import {
  signupSchema,
  consentSchema,
  remindersSchema,
  confirmIdentitySchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  twoFactorSetupSchema,
  twoFactorEnableSchema,
  twoFactorDisableSchema,
} from '../schemas/userSchemas.js';

const router = express.Router();

router.post('/signup', trustedOrigin, signupLimiter, validate({ body: signupSchema }), signup);
router.post('/login', trustedOrigin, loginLimiter, validate({ body: loginSchema }), login);
router.post('/refresh', trustedOrigin, refresh);
router.post('/logout', trustedOrigin, logout);

router.post('/verify-email', validate({ body: verifyEmailSchema }), verifyEmail);
router.post('/verify-email/resend', auth, resendEmailLimiter, resendVerification);
router.post(
  '/forgot-password',
  forgotPasswordLimiter,
  validate({ body: forgotPasswordSchema }),
  forgotPassword
);
router.post('/reset-password', validate({ body: resetPasswordSchema }), resetPassword);

router.get('/sessions', auth, listSessions);
router.delete('/sessions', auth, endAllSessions);
router.delete('/sessions/:id', auth, validate({ params: idParams }), endSession);

const twoFactorRoute = (path, schema, handler) =>
  router.post(path, auth, passwordCheckLimiter, validate({ body: schema }), handler);
twoFactorRoute('/2fa/setup', twoFactorSetupSchema, twoFactor.setup);
twoFactorRoute('/2fa/enable', twoFactorEnableSchema, twoFactor.enable);
twoFactorRoute('/2fa/disable', twoFactorDisableSchema, twoFactor.disable);

router.get('/profile', auth, getProfile);
router.put('/profile', auth, passwordCheckLimiter, validate({ body: updateProfileSchema }), updateProfile);
router.put(
  '/profile/password',
  auth,
  passwordCheckLimiter,
  validate({ body: changePasswordSchema }),
  changePassword
);

router.get('/consents', auth, account.getConsents);
router.post('/consents', auth, validate({ body: consentSchema }), account.acceptPrivacy);
router.put('/reminders', auth, validate({ body: remindersSchema }), account.setReminders);
router.get('/storage', auth, account.getStorageUse);
router.get('/access-history', auth, validate({ query: pageQuery }), account.getAccessHistory);
router.post(
  '/export',
  auth,
  passwordCheckLimiter,
  exportLimiter,
  validate({ body: confirmIdentitySchema }),
  account.exportData
);
router.post(
  '/delete-account',
  auth,
  passwordCheckLimiter,
  validate({ body: confirmIdentitySchema }),
  account.deleteEverything
);

export default router;
