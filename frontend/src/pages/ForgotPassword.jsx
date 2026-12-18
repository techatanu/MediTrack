import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthCard from '../components/AuthCard';
import * as authService from '../services/authService';
import { getErrorMessage } from '../utils/api';

const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setBusy(true);
        try {
            setMessage(await authService.forgotPassword(email.trim()));
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthCard title="Forgot password" error={error} onSubmit={handleSubmit}>
            {message ? (
                <p role="status">{message} It can take a few minutes. Check your spam folder too.</p>
            ) : (
                <>
                    <div className="structure">
                        <label htmlFor="forgot-email">Email address</label>
                        <input
                            id="forgot-email"
                            type="email"
                            className="form-control"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={busy}>
                        Send reset link
                    </button>
                </>
            )}
            <p className="forgot-password"><Link to="/login">Back to login</Link></p>
        </AuthCard>
    );
};

export default ForgotPassword;
