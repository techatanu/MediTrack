import { useState } from 'react';
import { Lock } from 'lucide-react';
import * as authService from '../services/authService';
import { getErrorMessage } from '../utils/api';

const Field = ({ id, label, ...props }) => (
    <div className="form-group">
        <label htmlFor={id}>{label}</label>
        <input id={id} required {...props} />
    </div>
);

const TwoFactorSettings = ({ initiallyEnabled }) => {
    // 'off' -> 'confirm' (scan and enter a code) -> 'codes' (save recovery codes) -> 'on'
    const [step, setStep] = useState(initiallyEnabled ? 'on' : 'off');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [setup, setSetup] = useState(null);
    const [recoveryCodes, setRecoveryCodes] = useState([]);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const submit = (action) => async (e) => {
        e.preventDefault();
        setError('');
        setSaving(true);
        try {
            await action();
            setPassword('');
            setCode('');
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    const start = submit(async () => {
        const { secret, uri } = await authService.setupTwoFactor(password);
        // Drawn in the browser, so the secret never goes to a QR code website.
        const { default: QRCode } = await import('qrcode');
        const svg = await QRCode.toString(uri, { type: 'svg', margin: 2 });
        setSetup({ secret, qr: `data:image/svg+xml,${encodeURIComponent(svg)}` });
        setStep('confirm');
    });

    const confirm = submit(async () => {
        setRecoveryCodes(await authService.enableTwoFactor(code));
        setSetup(null);
        setStep('codes');
    });

    const turnOff = submit(async () => {
        await authService.disableTwoFactor(password, code);
        setStep('off');
    });

    const passwordField = (
        <Field
            id="two-factor-password"
            label="Your password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
        />
    );
    const actions = (label) => (
        <div className="form-actions">
            <button type="submit" disabled={saving} className="btn-save">
                <Lock size={18} />
                {label}
            </button>
        </div>
    );

    return (
        <section className="password-section" aria-labelledby="two-factor-title">
            <div className="section-header">
                <h2 className="section-title" id="two-factor-title">Two-step Login</h2>
            </div>

            {error && <div className="error-message" role="alert">{error}</div>}

            {step === 'off' && (
                <form onSubmit={start}>
                    <p className="two-factor-text">
                        Protect your account with a code from an authenticator app, such as Google
                        Authenticator, as well as your password.
                    </p>
                    <div className="edit-form">
                        {passwordField}
                        {actions('Set up two-step login')}
                    </div>
                </form>
            )}

            {step === 'confirm' && (
                <form onSubmit={confirm}>
                    <p className="two-factor-text">
                        Scan this with your authenticator app, then enter the code it shows.
                    </p>
                    <img className="two-factor-qr" src={setup.qr} alt="QR code for your authenticator app" />
                    <p className="two-factor-text">
                        Can't scan it? Enter this key in the app: <code>{setup.secret}</code>
                    </p>
                    <div className="edit-form">
                        <Field
                            id="two-factor-code"
                            label="6-digit code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                        />
                        {actions('Turn on')}
                    </div>
                </form>
            )}

            {step === 'codes' && (
                <>
                    <div className="success-message" role="status">Two-step login is on.</div>
                    <p className="two-factor-text">
                        Save these recovery codes somewhere safe, away from your phone. Each one lets
                        you log in once if you lose your phone. They won't be shown again.
                    </p>
                    <ul className="recovery-codes">
                        {recoveryCodes.map((c) => <li key={c}><code>{c}</code></li>)}
                    </ul>
                    <button
                        type="button"
                        className="btn-cancel"
                        onClick={() => { setRecoveryCodes([]); setStep('on'); }}
                    >
                        I have saved these codes
                    </button>
                </>
            )}

            {step === 'on' && (
                <form onSubmit={turnOff}>
                    <p className="two-factor-text">
                        Two-step login is on. To turn it off, enter your password and a code.
                    </p>
                    <div className="edit-form">
                        {passwordField}
                        <Field
                            id="two-factor-code"
                            label="Login or recovery code"
                            autoComplete="one-time-code"
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                        />
                        {actions('Turn off two-step login')}
                    </div>
                </form>
            )}
        </section>
    );
};

export default TwoFactorSettings;
