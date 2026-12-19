import { useCallback, useEffect, useState } from 'react';
import Button from '../components/Button';
import Field from '../components/Field';
import HealthCard from '../components/HealthCard';
import RecordPage from '../components/RecordPage';
import { recordType } from '../constants/records';
import { openShared, openSharedFile } from '../services/sharesService';
import { getErrorMessage } from '../utils/api';
import { formatDate } from '../utils/dates';
import '../components/AppLayout.css';
import './ViewReport.css';
import './Shared.css';

const readToken = () => window.location.hash.slice(1);

/** What a doctor sees after opening a share link. No account needed. */
const Shared = () => {
  const [token] = useState(readToken);
  const [pin, setPin] = useState('');
  const [result, setResult] = useState({ status: token ? 'loading' : 'failed', message: 'This link is incomplete. Ask for it again.' });
  const [open, setOpen] = useState(null);

  const load = useCallback(
    async (usedPin) => {
      try {
        const data = await openShared(token, usedPin || undefined);
        setResult({ status: 'open', data, pin: usedPin });
      } catch (err) {
        const message = getErrorMessage(err, 'Could not open this link. Check your connection and try again.');
        setResult({ status: err.response?.status === 401 ? 'pin' : 'failed', message: usedPin ? message : '', ...(err.response?.status !== 401 && { message }) });
      }
    },
    [token]
  );
  useEffect(() => {
    if (!token) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state changes only after the reply
    load('');
  }, [token, load]);

  const { status, data, message } = result;
  return (
    <main className="shared">
      <header>
        <strong>MediTrack</strong>
        {data && <span className="muted">Shared with you until {new Date(data.expiresAt).toLocaleString()}</span>}
      </header>
      {status === 'loading' && <p className="state">Opening…</p>}
      {status === 'failed' && <p className="notice-error" role="alert">{message}</p>}
      {status === 'pin' && (
        <form className="card" onSubmit={(e) => { e.preventDefault(); load(pin); }}>
          <h1>Enter the PIN</h1>
          <Field label="PIN" error={message}>
            {(props) => <input type="text" inputMode="numeric" autoComplete="off" maxLength={8} {...props} value={pin} onChange={(e) => setPin(e.target.value)} />}
          </Field>
          <div className="form-actions"><Button type="submit" disabled={!pin}>Open</Button></div>
        </form>
      )}
      {status === 'open' && (
        <>
          <h1>Medical records</h1>
          {data.healthCard && (
            <section className="card" aria-label="Health card">
              <h2>{data.healthCard.name}’s health card</h2>
              <p className="muted">Written by the patient or their family.{data.healthCard.dateOfBirth && ` Born ${formatDate(data.healthCard.dateOfBirth)}.`}</p>
              <HealthCard profile={data.healthCard} />
            </section>
          )}
          {data.records.length === 0 && !data.healthCard && <p className="state">These records were deleted.</p>}
          {data.records.map((record) => (
            <section key={record.id} className="card" aria-label={record.title}>
              <h2>{record.title}</h2>
              <p className="muted">
                {[record.person, recordType(record.category).label, formatDate(record.reportDate), record.doctor?.name].filter(Boolean).join(' · ')}
              </p>
              {record.description && <p className="shared-notes">{record.description}</p>}
              {record.files.length > 0 && open !== record.id && (
                <div className="form-actions">
                  <Button variant="outline" onClick={() => setOpen(record.id)}>
                    Show {record.files.length === 1 ? 'file' : `${record.files.length} pages`}
                  </Button>
                </div>
              )}
              {open === record.id && record.files.map((file, i) => (
                <RecordPage
                  key={file.id}
                  heading={record.files.length > 1 ? `Page ${i + 1} of ${record.files.length}` : 'File'}
                  fileName={`${record.title}${record.files.length > 1 ? ` ${i + 1}` : ''}`}
                  getFile={() => openSharedFile(token, result.pin || undefined, record.id, file.id)}
                />
              ))}
            </section>
          ))}
        </>
      )}
    </main>
  );
};

export default Shared;
