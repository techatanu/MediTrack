import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import * as authService from '../services/authService';
import { getErrorMessage } from '../utils/api';
import { deviceName } from '../utils/deviceName';

const SessionList = () => {
    const { logout } = useAuth();
    const navigate = useNavigate();
    const [sessions, setSessions] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        authService.listSessions()
            .then((list) => { if (!cancelled) setSessions(list); })
            .catch((err) => { if (!cancelled) setError(getErrorMessage(err, 'Could not load your devices')); });
        return () => { cancelled = true; };
    }, []);

    const run = async (action) => {
        setBusy(true);
        setError('');
        try {
            await action();
        } catch (err) {
            setError(getErrorMessage(err, 'Could not sign out that device. Please try again.'));
        } finally {
            setBusy(false);
        }
    };

    const endOne = (id) => run(async () => {
        await authService.endSession(id);
        setSessions((list) => list.filter((s) => s.id !== id));
    });

    const endAll = () => run(async () => {
        await authService.endAllSessions();
        logout();
        navigate('/login', { replace: true });
    });

    return (
        <section className="password-section" aria-labelledby="devices-title">
            <div className="section-header">
                <h2 className="section-title" id="devices-title">Signed-in Devices</h2>
            </div>

            {error && <div className="error-message" role="alert">{error}</div>}
            {!sessions && !error && <p>Loading devices...</p>}

            {sessions && (
                <>
                    <ul className="session-list">
                        {sessions.map((s) => (
                            <li key={s.id} className="session-item">
                                <div>
                                    <p className="info-value">{deviceName(s.userAgent)}</p>
                                    <p className="info-label">
                                        {s.current
                                            ? 'This device'
                                            : `Last used ${new Date(s.lastUsedAt).toLocaleString()}`}
                                    </p>
                                </div>
                                {!s.current && (
                                    <button
                                        type="button"
                                        className="btn-cancel"
                                        disabled={busy}
                                        aria-label={`Sign out ${deviceName(s.userAgent)}`}
                                        onClick={() => endOne(s.id)}
                                    >
                                        Sign out
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                    <button type="button" className="btn-cancel" disabled={busy} onClick={endAll}>
                        Log out of all devices
                    </button>
                </>
            )}
        </section>
    );
};

export default SessionList;
