import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthCard from '../components/AuthCard';
import { useAuth } from '../contexts/AuthContext';
import * as authService from '../services/authService';
import { getErrorMessage } from '../utils/api';
import { useLinkToken } from '../utils/useLinkToken';

const VerifyEmail = () => {
    const token = useLinkToken();
    const { updateSession } = useAuth();
    const [done, setDone] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    // A button rather than confirming on load: some mail apps open links to scan them,
    // which would use up the link.
    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setBusy(true);
        try {
            await authService.verifyEmail(token);
            updateSession({ emailVerified: true });
            setDone(true);
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthCard title="Confirm email" error={error} onSubmit={handleSubmit}>
            {done && <p role="status">Thank you. Your email is confirmed.</p>}
            {!done && token && (
                <button type="submit" className="btn btn-primary" disabled={busy}>
                    Confirm my email
                </button>
            )}
            {!done && !token && <p>This link is incomplete. Open it again from the email.</p>}
            <p className="forgot-password"><Link to="/dashboard">Go to MediTrack</Link></p>
        </AuthCard>
    );
};

export default VerifyEmail;
