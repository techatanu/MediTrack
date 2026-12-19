import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as authService from '../services/authService';
import { refreshSession, setUnauthorizedHandler } from '../utils/api';
import {
  clearSession,
  mayHaveSession,
  removeLegacySession,
  setToken,
  startSession,
} from '../utils/session';

const AuthContext = createContext();

const NO_FEATURES = {};
const SIGNED_OUT = { status: 'signedOut', firstName: '' };

// Co-locating the hook with its provider is the usual React pattern; fast refresh just
// does a full reload when this file changes.
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  // status: 'restoring' | 'signedIn' | 'signedOut' | 'unreachable'
  const [auth, setAuth] = useState(() =>
    mayHaveSession() ? { status: 'restoring', firstName: '' } : SIGNED_OUT
  );
  const navigate = useNavigate();

  const signOutLocally = useCallback(() => {
    clearSession();
    setAuth(SIGNED_OUT);
  }, []);

  // Takes the { user, token } (and features) returned by authService.login / signup.
  const login = useCallback(({ user, token, features }) => {
    startSession(token);
    setAuth({
      status: 'signedIn',
      firstName: user?.firstName || '',
      emailVerified: user?.emailVerified,
      needsConsent: Boolean(user?.needsConsent),
      // Older servers don't send this; the app then hides what they can't do.
      features: features ?? {}
    });
  }, []);

  // Partial update: { token } after a password change (old tokens are revoked),
  // { firstName, emailVerified } when the profile changes.
  const updateSession = useCallback(({ token, ...changes }) => {
    if (token) setToken(token);
    setAuth((prev) => ({ ...prev, ...changes }));
  }, []);

  const logout = useCallback(() => {
    // Best effort: the user is signed out here even if the server can't be reached.
    authService.logout().catch(() => {});
    signOutLocally();
  }, [signOutLocally]);

  // After a page load the access token is gone; get a new one with the refresh cookie.
  useEffect(() => {
    removeLegacySession();
    if (auth.status !== 'restoring') return undefined;
    let cancelled = false;
    refreshSession()
      .then((session) => {
        if (!cancelled) login(session);
      })
      .catch((err) => {
        if (cancelled) return;
        // 4xx: this session can't be restored. 5xx or no answer: the server is down.
        if (err.response?.status < 500) signOutLocally();
        else setAuth({ status: 'unreachable', firstName: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [auth.status, login, signOutLocally]);

  const retry = useCallback(() => setAuth({ status: 'restoring', firstName: '' }), []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOutLocally();
      navigate('/login', { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [signOutLocally, navigate]);

  const value = useMemo(() => ({
    user: auth.status === 'signedIn' ? { firstName: auth.firstName, emailVerified: auth.emailVerified, needsConsent: auth.needsConsent } : null,
    status: auth.status,
    features: auth.features ?? NO_FEATURES,
    isAuthenticated: auth.status === 'signedIn',
    login,
    updateSession,
    logout,
    retry
  }), [auth, login, updateSession, logout, retry]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
