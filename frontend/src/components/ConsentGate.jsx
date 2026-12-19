import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { acceptPrivacy } from '../services/accountService';
import { getErrorMessage } from '../utils/api';
import AuthCard from './AuthCard';

/** Asks people who signed up before the current privacy notice to read it, once. */
const ConsentGate = ({ children }) => {
  const { user, updateSession, logout } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!user?.needsConsent) return children;

  const accept = async () => {
    setBusy(true);
    try {
      await acceptPrivacy();
      updateSession({ needsConsent: false });
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save your answer. Please try again.'));
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Our privacy notice">
      <p>
        Please read the <Link to="/privacy">privacy notice</Link>. It says what MediTrack keeps about you and your
        family, why, and how to take a copy or delete it.
      </p>
      {error && <p className="notice-error" role="alert">{error}</p>}
      <div className="d-grid">
        <button type="button" className="btn btn-primary" onClick={accept} disabled={busy}>I have read it and agree</button>
      </div>
      <p className="forgot-password">
        Don’t agree? You can <Link to="/profile">export or delete your account</Link>, or{' '}
        <button type="button" className="link-button" onClick={logout}>log out</button>.
      </p>
    </AuthCard>
  );
};

export default ConsentGate;
