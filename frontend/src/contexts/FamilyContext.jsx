import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { listProfiles } from '../services/profilesService';
import { useAuth } from './AuthContext';

const FamilyContext = createContext(null);
const STORAGE_KEY = 'selectedProfile'; // an id only, never a name

// eslint-disable-next-line react-refresh/only-export-components
export const useFamily = () => useContext(FamilyContext);

/** The account's profiles, and which one every screen is showing ('' means everyone). */
export const FamilyProvider = ({ children }) => {
  const { features, isAuthenticated } = useAuth();
  const enabled = isAuthenticated && Boolean(features.records);
  const [profiles, setProfiles] = useState([]);
  const [chosen, setChosen] = useState(() => localStorage.getItem(STORAGE_KEY) ?? '');

  const reload = useCallback(async () => setProfiles(await listProfiles()), []);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    listProfiles()
      .then((list) => !cancelled && setProfiles(list))
      .catch(() => {}); // the screens still work, showing everyone's records
    return () => {
      cancelled = true;
      setProfiles([]);
    };
  }, [enabled]);

  const select = useCallback((id) => {
    setChosen(id);
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
  }, []);

  const value = useMemo(() => {
    // Ignore a remembered profile that was deleted or belongs to another account.
    const selected = enabled ? (profiles.find((p) => p._id === chosen) ?? null) : null;
    return {
      enabled,
      profiles,
      selected,
      selectedId: selected?._id ?? '',
      nameOf: (id) => profiles.find((p) => p._id === id)?.name,
      select,
      reload,
    };
  }, [enabled, profiles, chosen, select, reload]);

  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>;
};
