// The access token lives only in this variable, so a script injected into the page can't
// find it in storage and it is gone when the tab closes. The httpOnly refresh cookie,
// which page scripts can't read at all, is what keeps a user signed in across reloads.
let accessToken = null;

export const getToken = () => accessToken;
export const setToken = (token) => {
  accessToken = token;
};

// Not a credential: just "this browser has logged in", so that visitors who never did
// don't trigger a refresh request on every page load.
const HINT_KEY = "hasSession";

// Storage can throw (private mode, blocked site data); treat that as "no session".
const withStorage = (action) => {
  try {
    return action(localStorage);
  } catch {
    return null;
  }
};

export const mayHaveSession = () => withStorage((s) => s.getItem(HINT_KEY)) === "1";

export const startSession = (token) => {
  setToken(token);
  withStorage((s) => s.setItem(HINT_KEY, "1"));
};

export const clearSession = () => {
  setToken(null);
  withStorage((s) => s.removeItem(HINT_KEY));
};

// Older versions kept a 24-hour token and the user's name here.
export const removeLegacySession = () =>
  withStorage((s) => ["token", "firstName", "username"].forEach((key) => s.removeItem(key)));
