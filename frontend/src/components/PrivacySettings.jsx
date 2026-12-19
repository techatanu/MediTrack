import { startTransition, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { deleteAccount, exportData, getStorageUse, setReminders } from '../services/accountService';
import { getErrorMessage } from '../utils/api';
import { saveBlob } from '../utils/files';
import Button from './Button';
import ConfirmDialog from './ConfirmDialog';
import Field from './Field';

const megabytes = (bytes) => `${Math.ceil(bytes / 1024 / 1024)} MB`;

/** Export and deletion. Both ask for the password again. */
const PrivacySettings = ({ twoFactorEnabled, remindersEnabled }) => {
  const { logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reminders, setRemindersOn] = useState(remindersEnabled);
  const [storage, setStorage] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getStorageUse().then((use) => !cancelled && setStorage(use)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleReminders = async (e) => {
    const enabled = e.target.checked;
    setRemindersOn(enabled);
    try {
      await setReminders(enabled);
      toast.success(enabled ? 'Reminders are on' : 'Reminders are off');
    } catch (err) {
      setRemindersOn(!enabled);
      toast.error(getErrorMessage(err, 'Could not save. Please try again.'));
    }
  };

  // An export's error arrives as a file too, so its message has to be read out of it.
  const messageOf = async (err, fallback) => {
    if (err.response?.data instanceof Blob) {
      try {
        return JSON.parse(await err.response.data.text()).error.message;
      } catch {
        return fallback;
      }
    }
    return getErrorMessage(err, fallback);
  };

  const download = async () => {
    setError('');
    setBusy(true);
    try {
      saveBlob(await exportData(password, code || undefined), 'meditrack-export.zip');
      toast.success('Your data was exported');
      setCode('');
    } catch (err) {
      setError(await messageOf(err, 'Could not export your data. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setError('');
    try {
      await deleteAccount(password, code || undefined);
      toast.success('Your account and all records were deleted');
      // One update: otherwise the page sees the logout first and redirects to /login.
      startTransition(() => {
        logout();
        navigate('/', { replace: true });
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Could not delete your account. Please try again.'));
      setConfirming(false);
    }
  };

  return (
    <section className="password-section" aria-labelledby="privacy-title">
      <div className="section-header">
        <h2 className="section-title" id="privacy-title">Privacy and your data</h2>
      </div>
      <p className="two-factor-text">
        <Link to="/access-history">See who opened your records</Link> · <Link to="/privacy">Privacy notice</Link>
      </p>
      {storage && (
        <p className="two-factor-text">You are using {megabytes(storage.used)} of {megabytes(storage.limit)}.</p>
      )}
      {reminders !== undefined && (
        <label className="check">
          <input type="checkbox" checked={reminders} onChange={toggleReminders} />
          <span>Email me the day before a follow-up date</span>
        </label>
      )}
      <div className="field-grid">
        <Field label="Password, to export or delete">
          {(props) => <input type="password" autoComplete="current-password" {...props} value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        {twoFactorEnabled && (
          <Field label="Login code, to export or delete">
            {(props) => <input type="text" autoComplete="one-time-code" {...props} value={code} onChange={(e) => setCode(e.target.value)} />}
          </Field>
        )}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="privacy-actions">
        <Button variant="outline" onClick={download} disabled={busy || !password}>{busy ? 'Preparing…' : 'Export your data'}</Button>
        <Button variant="danger" onClick={() => setConfirming(true)} disabled={busy || !password}>Delete account</Button>
      </div>
      {confirming && (
        <ConfirmDialog title="Delete your account?" confirmLabel="Delete everything" onConfirm={remove} onCancel={() => setConfirming(false)}>
          <p>This deletes your account, every family profile, all records and their files. It cannot be undone. Export your data first if you want a copy.</p>
        </ConfirmDialog>
      )}
    </section>
  );
};

export default PrivacySettings;
