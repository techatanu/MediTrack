import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getErrorMessage } from '../utils/api';
import * as authService from '../services/authService';
import './Auth.css';

function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [code, setCode] = useState("");
    const [needsCode, setNeedsCode] = useState(false);
    const [loginError, setLoginError] = useState(null);
    const navigate = useNavigate();
    const { login } = useAuth();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoginError(null);

        const trimmedEmail = email.trim();
        if (!trimmedEmail || !password) {
            setLoginError('Please enter email and password');
            return;
        }

        try {
            const result = await authService.login(trimmedEmail, password, needsCode ? code : undefined);
            if (result.twoFactorRequired) {
                setNeedsCode(true);
                return;
            }
            login(result);
            navigate('/dashboard', { replace: true });
        } catch (err) {
            setLoginError(getErrorMessage(err, 'Login failed'));
        }
    }

    return (
        <div className="auth-wrapper">
            <div className="auth-inner">
                <form onSubmit={handleSubmit}>
                    <h3>Login</h3>
                    {needsCode ? (
                    <div className="structure">
                        <label htmlFor="login-code">Login code</label>
                        <input
                            id="login-code"
                            className="form-control"
                            placeholder="Enter code"
                            autoComplete="one-time-code"
                            autoFocus
                            required
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                        />
                        <p className="forgot-password">
                            Enter the code from your authenticator app, or a recovery code.
                        </p>
                    </div>
                    ) : (
                    <>
                    <div className="structure">
                        <label htmlFor="field-1">Email address</label>
                        <input
                            id="field-1"
                            type="email"
                            className="form-control"
                            placeholder="Enter email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>
                    <div className="structure">
                        <label htmlFor="field-2">Password</label>
                        <input
                            id="field-2"
                            type="password"
                            className="form-control"
                            placeholder="Enter Password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </div>
                    </>
                    )}
                    {loginError && <p style={{ color: 'red', marginBottom: '10px' }}>{loginError}</p>}
                    <div className="d-grid">
                        <button type="submit" className="btn btn-primary">
                            Submit
                        </button>
                    </div>
                    <p className="forgot-password">
                        <Link to="/forgot-password">Forgot password?</Link>
                    </p>
                    <p className="forgot-password text-right">
                        New user <a href="/signup">Register Here</a>
                    </p>
                </form>
            </div>
        </div>
    )
}

export default Login;