import api from "../utils/api";

// Each function resolves to the response's `data` payload and rejects with the axios
// error; use getErrorMessage() from utils/api for display.

/** @returns {Promise<{ user: object, token: string }>} */
export const signup = async ({ firstName, lastName, email, password }) =>
  (await api.post("/users/signup", { firstName, lastName, email, password })).data.data;

/** @returns {Promise<{ user: object, token: string }>} */
export const login = async (email, password) =>
  (await api.post("/users/login", { email, password })).data.data;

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
