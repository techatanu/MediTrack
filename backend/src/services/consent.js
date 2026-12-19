import { PRIVACY_VERSION } from '../constants/privacy.js';
import Consent from '../models/Consent.js';

/** @param {{ purpose: string, granted: boolean, profile?: ObjectId }} consent */
export const recordConsent = (user, consent) =>
  Consent.create({ user, version: PRIVACY_VERSION, ...consent });

export const listConsents = (user) => Consent.find({ user: user.id }).sort({ at: -1 }).lean();

export const hasChildConsent = (user, profile) =>
  Consent.exists({ user: user.id, purpose: 'child-profile', granted: true, profile });
