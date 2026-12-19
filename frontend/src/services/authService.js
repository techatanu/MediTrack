import { PRIVACY_VERSION } from "../constants/privacy";
import api from "../utils/api";

// Each function resolves to the response's `data` payload and rejects with the axios
// error; use getErrorMessage() from utils/api for display.

/** @returns {Promise<{ user: object, token: string }>} */
export const signup = async ({ firstName, lastName, email, password }) =>
  (await api.post("/users/signup", {
    firstName,
    lastName,
    email,
    password,
    privacyVersion: PRIVACY_VERSION, // the form only submits once it is accepted
  })).data.data;

/**
 * Without a code, an account with two-step login on answers { twoFactorRequired: true }.
 * @returns {Promise<{ user: object, token: string } | { twoFactorRequired: true }>}
 */
export const login = async (email, password, code) =>
  (await api.post("/users/login", { email, password, code })).data.data;

export const getProfile = async () => (await api.get("/users/profile")).data.data;

export const updateProfile = async (fields) => (await api.put("/users/profile", fields)).data.data;

/** @returns {Promise<{ token: string }>} a new token; all older tokens are revoked. */
export const changePassword = async (currentPassword, newPassword) =>
  (await api.put("/users/profile/password", { currentPassword, newPassword })).data.data;

/** Ends this device's session on the server. */
export const logout = async () => {
  await api.post("/users/logout");
};

/** @returns {Promise<{ id: string, userAgent: string|null, createdAt: string, lastUsedAt: string, current: boolean }[]>} */
export const listSessions = async () => (await api.get("/users/sessions")).data.data;

export const endSession = async (id) => {
  await api.delete(`/users/sessions/${id}`);
};

/** Ends every session of this user, including this one. */
export const endAllSessions = async () => {
  await api.delete("/users/sessions");
};

/** @returns {Promise<{ secret: string, uri: string }>} for the authenticator app; not active until enabled */
export const setupTwoFactor = async (currentPassword) =>
  (await api.post("/users/2fa/setup", { currentPassword })).data.data;

/** @returns {Promise<string[]>} recovery codes, only available this once */
export const enableTwoFactor = async (code) =>
  (await api.post("/users/2fa/enable", { code })).data.data.recoveryCodes;

export const disableTwoFactor = async (currentPassword, code) => {
  await api.post("/users/2fa/disable", { currentPassword, code });
};

/** @returns {Promise<string>} a message that is the same whether or not the account exists */
export const forgotPassword = async (email) =>
  (await api.post("/users/forgot-password", { email })).data.data.message;

export const resetPassword = async (token, newPassword) => {
  await api.post("/users/reset-password", { token, newPassword });
};

export const verifyEmail = async (token) => {
  await api.post("/users/verify-email", { token });
};

export const resendVerification = async () => {
  await api.post("/users/verify-email/resend");
};
