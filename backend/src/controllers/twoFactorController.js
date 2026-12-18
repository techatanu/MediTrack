import User from '../models/User.js';
import HttpError from '../utils/httpError.js';
import * as twoFactor from '../services/twoFactor.js';

const WRONG_CODE = 'That code is incorrect or was already used';

const userWithPassword = async (userId, currentPassword) => {
  const user = await User.findById(userId).select('+password');
  if (!user) throw new HttpError(404, 'User not found');
  if (!(await user.matchPassword(currentPassword))) {
    throw new HttpError(403, 'Current password is incorrect');
  }
  return user;
};

export const setup = async (req, res) => {
  const user = await userWithPassword(req.user.id, req.valid.body.currentPassword);
  if (user.twoFactorEnabled) throw new HttpError(409, 'Two-step login is already on');
  res.json({ data: await twoFactor.startTwoFactorSetup(user) });
};

export const enable = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (user?.twoFactorEnabled) throw new HttpError(409, 'Two-step login is already on');
  const recoveryCodes = await twoFactor.enableTwoFactor(req.user.id, req.valid.body.code);
  if (!recoveryCodes) throw new HttpError(400, WRONG_CODE);
  res.json({ data: { recoveryCodes } });
};

export const disable = async (req, res) => {
  const { currentPassword, code } = req.valid.body;
  await userWithPassword(req.user.id, currentPassword);
  if (!(await twoFactor.useTwoFactorCode(req.user.id, code))) throw new HttpError(400, WRONG_CODE);
  await twoFactor.disableTwoFactor(req.user.id);
  res.status(204).end();
};
