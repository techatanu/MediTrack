import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthCard from '../components/AuthCard';
import * as authService from '../services/authService';
import { getErrorMessage } from '../utils/api';
import { useLinkToken } from '../utils/useLinkToken';

const ResetPassword = () => {
    const token = useLinkToken();
    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [done, setDone] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (password !== confirmation) {
            setError('The passwords do not match.');
            return;
        }
        setBusy(true);
        try {
            await authService.resetPassword(token, password);
            setDone(true);
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    if (done) {
        return (
            <AuthCard title="All set">
                <p role="status">Your password has been changed and every device was signed out.</p>
                <p className="forgot-password"><Link to="/login">Log in</Link></p>
            </AuthCard>
        );
    }

    const field = (id, label, value, onChange) => (
        <div className="structure">
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                type="password"
                className="form-control"
                autoComplete="new-password"
                minLength={8}
                required
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />
        </div>
    );

    return (
        <AuthCard title="New password" error={error} onSubmit={handleSubmit}>
            {token ? (
                <>
                    {field('new-password', 'New password', password, setPassword)}
                    {field('confirm-password', 'Confirm new password', confirmation, setConfirmation)}
                    <button type="submit" className="btn btn-primary" disabled={busy}>
                        Set new password
                    </button>
                </>
            ) : (
                <p>This link is incomplete. Open it again from the email.</p>
            )}
            <p className="forgot-password"><Link to="/forgot-password">Ask for a new link</Link></p>
        </AuthCard>
    );
};

export default ResetPassword;
