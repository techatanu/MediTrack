import { startTransition, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getErrorMessage } from '../utils/api';
import * as authService from '../services/authService';
import './Auth.css';

function Signup() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [fname, setFName] = useState("");
    const [lname, setLName] = useState("");
    const [agreed, setAgreed] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const navigate = useNavigate();
    const { login } = useAuth();

    const handleRegister = async (e) => {
        e.preventDefault();
        setErrorMsg("");

        const trimmedEmail = (email || "").trim();
        if (!trimmedEmail) {
            setErrorMsg("Please enter a valid email.");
            return;
        }
        if (!password || password.length < 8) {
            setErrorMsg("Password must be at least 8 characters.");
            return;
        }

        if (!agreed) {
            setErrorMsg("Please read and accept the privacy notice.");
            return;
        }

        try {
            const session = await authService.signup({
                firstName: fname,
                lastName: lname,
                email: trimmedEmail,
                password
            });
            // One update: otherwise PublicRoute sees the login first and redirects to /dashboard.
            startTransition(() => {
                login(session);
                navigate('/complete-profile', { replace: true });
            });
        } catch (err) {
            setErrorMsg(getErrorMessage(err, 'Signup failed. Please try again.'));
        }
    };

    return (
        <div className="auth-wrapper">
            <div className="auth-inner">
                <form onSubmit={handleRegister}>
                    <h3>Sign Up</h3>
                    <div className="structure">
                        <label htmlFor="field-1">First name</label>
                        <input
                            id="field-1"
                            type="text"
                            className="form-control"
                            placeholder="Enter first name"
                            value={fname}
                            onChange={(e) => setFName(e.target.value)}
                            required
                        />
                    </div>
                    <div className="structure">
                        <label htmlFor="field-2">Last name</label>
                        <input
                            id="field-2"
                            type="text"
                            className="form-control"
                            placeholder="Enter Last name"
                            value={lname}
                            onChange={(e) => setLName(e.target.value)}
                        />
                    </div>
                    <div className="structure">
                        <label htmlFor="field-3">Email</label>
                        <input
                            id="field-3"
                            type="email"
                            className="form-control"
                            placeholder="Enter email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>
                    <div className="structure">
                        <label htmlFor="field-4">Password</label>
                        <input
                            id="field-4"
                            type="password"
                            className="form-control"
                            placeholder="Enter password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                    </div>
                    <label className="consent">
                        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required />
                        <span>I have read the <Link to="/privacy" target="_blank">privacy notice</Link> and agree to MediTrack keeping my health records.</span>
                    </label>
                    <div className="d-grid">
                        <button type="submit" className="btn btn-primary">
                            Sign Up
                        </button>
                    </div>
                    <p className="forgot-password text-right">
                        Already registered <Link to="/login">Login</Link>
                    </p>
                    {errorMsg && <div style={{ color: 'red', marginTop: '10px' }}>{errorMsg}</div>}
                </form>
            </div>
        </div>
    );
}

export default Signup;