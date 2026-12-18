import axios from "axios";
import { getToken, setToken } from "./session";

// In production the API is reached through the /api rewrite in vercel.json. It has to be
// the same site as the app, or browsers won't send the refresh cookie.
// Locally this must match the backend's default PORT (5050).
export const API_BASE_URL = import.meta.env.PROD
  ? "/api"
  : import.meta.env.VITE_API_URL || "http://localhost:5050/api";

// No default Content-Type: axios picks JSON for objects and multipart for FormData.
// (Forcing application/json would make axios serialise FormData uploads as JSON.)
// withCredentials sends the refresh cookie locally, where the API is on another port.
const api = axios.create({ baseURL: API_BASE_URL, withCredentials: true });

api.interceptors.request.use((cfg) => {
  const token = getToken();
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

// Registered by AuthProvider: logs out and redirects when the session is rejected.
let unauthorizedHandler = null;
export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

let refreshing = null;
/**
 * Trades the refresh cookie for a new access token. Simultaneous callers share one request.
 * @returns {Promise<{ user: object, token: string }>}
 */
export const refreshSession = () => {
  refreshing ??= api
    .post("/users/refresh")
    .then((res) => {
      setToken(res.data.data.token);
      return res.data.data;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

// On these endpoints a 401 isn't an expired access token, so refreshing can't help.
const SESSION_ENDPOINTS = ["/users/login", "/users/signup", "/users/refresh", "/users/logout"];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    if (response?.status !== 401 || SESSION_ENDPOINTS.includes(config?.url)) throw error;

    if (!config.isRetry) {
      try {
        await refreshSession();
      } catch (refreshError) {
        // Only a 401 means the session is over; the server being down doesn't.
        if (refreshError.response?.status === 401) unauthorizedHandler?.();
        throw refreshError;
      }
      return api({ ...config, isRetry: true });
    }

    unauthorizedHandler?.();
    throw error;
  }
);

// User-facing message for a failed request: the first field-level validation message,
// else the backend's error message, else a fallback.
export const getErrorMessage = (err, fallback = "Something went wrong. Please try again.") => {
  if (!err?.response) return "Network error. Please check your connection and try again.";
  const body = err.response.data;
  return body?.error?.details?.[0]?.message || body?.error?.message || fallback;
};

export default api;
