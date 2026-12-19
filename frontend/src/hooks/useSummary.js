import { useEffect, useState } from 'react';
import { useFamily } from '../contexts/FamilyContext';
import { getSummary } from '../services/findingsService';

/** The confirmed results of the selected person, or of the account holder if it's "Everyone". */
export const useSummary = () => {
  const { profiles, selected } = useFamily();
  const person = selected ?? profiles.find((p) => p.relationship === 'self');
  const id = person?._id;
  const [result, setResult] = useState({});

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    getSummary(id)
      .then((summary) => !cancelled && setResult({ id, summary }))
      .catch(() => !cancelled && setResult({ id, error: true }));
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Never show one person's results under another's name while the new ones load.
  return { person, ...(result.id === id ? result : {}) };
};
