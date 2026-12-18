import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import * as authService from '../services/authService';
import { getErrorMessage } from '../utils/api';

const VerifyEmailBanner = () => {
    const { user } = useAuth();
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);

    // Only for a definite "no": an older API doesn't send this field at all.
    if (user?.emailVerified !== false) return null;

    const resend = async () => {
        setBusy(true);
        try {
            await authService.resendVerification();
            setMessage('Email sent. Check your spam folder too.');
        } catch (err) {
            setMessage(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="verify-banner">
            <p>Please confirm your email address, so you can get back in if you forget your password.</p>
            {message
                ? <p role="status">{message}</p>
                : <button type="button" onClick={resend} disabled={busy}>Send the email again</button>}
        </div>
    );
};

export default VerifyEmailBanner;
