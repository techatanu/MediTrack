import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import Field from '../components/Field';
import { recordType } from '../constants/records';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { useToast } from '../contexts/ToastContext';
import { listReports } from '../services/reportsService';
import { createShare, listShares, revokeShare } from '../services/sharesService';
import { getErrorMessage } from '../utils/api';
import { formatDate } from '../utils/dates';
import './Share.css';

const LIFETIMES = [
  { hours: 1, label: '1 hour' },
  { hours: 24, label: '24 hours' },
  { hours: 72, label: '3 days' },
  { hours: 168, label: '7 days' },
];

const ShareResult = ({ share, onDone }) => {
  const toast = useToast();
  const [qr, setQr] = useState('');
  // After '#', so the secret is never sent to a server as part of an address.
  const link = `${window.location.origin}/shared#${share.token}`;

  useEffect(() => {
    let cancelled = false;
    import('qrcode')
      .then(({ toString }) => toString(link, { type: 'svg', margin: 2 }))
      .then((svg) => !cancelled && setQr(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [link]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy. Select the link and copy it yourself.');
    }
  };

  return (
    <section className="card share-result" aria-label="Your share link">
      <h2>Ask your doctor to scan this</h2>
      {qr && <img src={qr} alt="QR code of the share link" />}
      <Field label="Or send them the link">
        {(props) => <input type="text" readOnly {...props} value={link} onFocus={(e) => e.target.select()} />}
      </Field>
      <p className="muted">
        It works until {new Date(share.expiresAt).toLocaleString()}{share.hasPin && ', with the PIN you chose'}. This is the
        only time it is shown.
      </p>
      <div className="form-actions">
        <Button onClick={copy}>Copy link</Button>
        <Button variant="outline" onClick={onDone}>Done</Button>
      </div>
    </section>
  );
};

const Share = () => {
  const { user } = useAuth();
  const { profiles, selectedId, selected } = useFamily();
  const toast = useToast();
  const [params] = useSearchParams();
  const [records, setRecords] = useState(null);
  const [shares, setShares] = useState([]);
  const [chosen, setChosen] = useState(() => params.getAll('record'));
  const [card, setCard] = useState(params.get('card') ?? '');
  const [hours, setHours] = useState(24);
  const [pin, setPin] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listReports({ sort: '-reportDate', limit: 50, ...(selectedId && { profile: selectedId }) })
      .then((found) => !cancelled && setRecords(found.reports))
      .catch(() => !cancelled && setRecords([]));
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  useEffect(() => {
    let cancelled = false;
    listShares().then((list) => !cancelled && setShares(list)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [created]);

  const toggle = (id) => setChosen((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));

  const create = async (e) => {
    e.preventDefault();
    if (!chosen.length && !card) return setError('Choose at least one record or a health card');
    if (pin && !/^\d{4,8}$/.test(pin)) return setError('Use a PIN of 4 to 8 digits');
    setError('');
    setBusy(true);
    try {
      setCreated(await createShare({ records: chosen, healthCard: card || undefined, hours, pin: pin || undefined, label: label.trim() || undefined }));
      setChosen([]);
      setPin('');
      setLabel('');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not create the link. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id) => {
    try {
      await revokeShare(id);
      setShares((list) => list.map((s) => (s.id === id ? { ...s, active: false } : s)));
      toast.success('The link no longer works');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not turn off the link. Please try again.'));
    }
  };

  const active = shares.filter((s) => s.active);

  return (
    <AppLayout title="Share with a doctor">
      {created ? (
        <ShareResult share={created} onDone={() => setCreated(null)} />
      ) : user?.emailVerified === false ? (
        <p className="card">Confirm your email address first. Use the link we sent you, or ask for a new one on the dashboard.</p>
      ) : (
        <form className="card" onSubmit={create} noValidate>
          <h2>{selected ? `Choose ${selected.name}’s records` : 'Choose records'}</h2>
          {!records && <p className="state">Loading…</p>}
          {records?.length === 0 && <p className="state">No records to share.</p>}
          {records?.length > 0 && (
            <ul className="share-records">
              {records.map((r) => (
                <li key={r._id}>
                  <label className="check">
                    <input type="checkbox" checked={chosen.includes(r._id)} onChange={() => toggle(r._id)} />
                    <span>{r.title} <span className="muted">· {recordType(r.category).label} · {formatDate(r.reportDate)}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="field-grid">
            <Field label="Include a health card">
              {(props) => (
                <select {...props} value={card} onChange={(e) => setCard(e.target.value)}>
                  <option value="">No</option>
                  {profiles.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                </select>
              )}
            </Field>
            <Field label="The link works for">
              {(props) => (
                <select {...props} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                  {LIFETIMES.map((l) => <option key={l.hours} value={l.hours}>{l.label}</option>)}
                </select>
              )}
            </Field>
            <Field label="PIN (optional)" hint="4 to 8 digits. Tell it to the doctor separately.">
              {(props) => <input type="text" inputMode="numeric" autoComplete="off" maxLength={8} {...props} value={pin} onChange={(e) => setPin(e.target.value)} />}
            </Field>
            <Field label="Who is it for? (optional)" hint="Only you can see this.">
              {(props) => <input type="text" maxLength={100} {...props} value={label} onChange={(e) => setLabel(e.target.value)} />}
            </Field>
          </div>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="form-actions">
            <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create link'}</Button>
          </div>
        </form>
      )}

      {active.length > 0 && (
        <section className="card">
          <h2>Links that still work</h2>
          <ul>
            {active.map((s) => (
              <li key={s.id} className="share-item">
                <span>
                  {s.label || 'Share link'}
                  <span className="muted">
                    {' '}· {s.records} {s.records === 1 ? 'record' : 'records'}{s.healthCard && ' and a health card'} · until {new Date(s.expiresAt).toLocaleString()}
                  </span>
                </span>
                <Button variant="outline" aria-label={`Turn off ${s.label || 'share link'}`} onClick={() => revoke(s.id)}>Turn off</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AppLayout>
  );
};

export default Share;
