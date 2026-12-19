import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import Field from '../components/Field';
import { useToast } from '../contexts/ToastContext';
import { getFindings, saveFindings } from '../services/findingsService';
import { getErrorMessage } from '../utils/api';
import './ReviewFindings.css';

const LAB_FIELDS = [
  { name: 'test', label: 'Test' },
  { name: 'value', label: 'Result', number: true },
  { name: 'unit', label: 'Unit' },
  { name: 'low', label: 'Normal from', number: true },
  { name: 'high', label: 'Normal to', number: true },
];
const MEDICINE_FIELDS = [
  { name: 'name', label: 'Medicine' },
  { name: 'strength', label: 'Strength' },
  { name: 'frequency', label: 'How often' },
  { name: 'duration', label: 'How long' },
];
let nextKey = 0;
const toRow = (fields) => (item) => ({
  key: (nextKey += 1),
  page: item.page,
  sure: item.sure !== false,
  values: Object.fromEntries(fields.map((f) => [f.name, item[f.name] ?? ''])),
});
const isNumber = (text) => /^\d+(\.\d+)?$/.test(String(text).trim());

// Message for each wrong field of a row.
const checkRow = (fields, { values }) =>
  Object.fromEntries(
    fields
      .map(({ name, label, number }, i) => {
        const text = String(values[name]).trim();
        if (i === 0 && !text) return [name, `Enter the ${label.toLowerCase()}`];
        if (name === 'value' && !text) return [name, 'Enter the result'];
        if (number && text && !isNumber(text)) return [name, 'Use a number'];
        return null;
      })
      .filter(Boolean)
  );
const toRequest = (fields, { values, page }) => ({
  page,
  ...Object.fromEntries(
    fields
      .map(({ name, number }) => [name, String(values[name]).trim(), number])
      .filter(([, text]) => text)
      .map(([name, text, number]) => [name, number ? Number(text) : text])
  ),
});

const Rows = ({ title, fields, rows, errors, onChange }) => (
  <section className="card" aria-label={title}>
    <h2>{title}</h2>
    {rows.length === 0 && <p className="muted">None.</p>}
    {rows.map((row, i) => (
      <div key={row.key} role="group" aria-label={`${title}, row ${i + 1}`} className={`finding ${row.sure ? '' : 'unsure'}`}>
        <div className="finding-grid">
          {fields.map(({ name, label, number }) => (
            <Field key={name} label={label} error={errors[row.key]?.[name]}>
              {(props) => (
                <input
                  type="text"
                  inputMode={number ? 'decimal' : undefined}
                  maxLength={80}
                  {...props}
                  value={row.values[name]}
                  onChange={(e) =>
                    onChange(rows.map((r) => (r.key === row.key ? { ...r, values: { ...r.values, [name]: e.target.value } } : r)))
                  }
                />
              )}
            </Field>
          ))}
        </div>
        <div className="finding-foot">
          <span className="muted">
            {!row.sure && <strong>Please check this one carefully. </strong>}
            {row.page && `From page or file ${row.page}`}
          </span>
          <Button variant="outline" aria-label={`Remove row ${i + 1} of ${title.toLowerCase()}`} onClick={() => onChange(rows.filter((r) => r.key !== row.key))}>
            Remove
          </Button>
        </div>
      </div>
    ))}
    <div className="form-actions">
      <Button variant="outline" onClick={() => onChange([...rows, toRow(fields)({})])}>Add a row</Button>
    </div>
  </section>
);

/** The user checks, corrects and confirms what was read from a record. */
const ReviewFindings = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [labs, setLabs] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getFindings(id)
      .then((findings) => {
        if (cancelled) return;
        const from = findings.found ?? findings;
        setLabs(from.labs.map(toRow(LAB_FIELDS)));
        setMedicines(from.medicines.map(toRow(MEDICINE_FIELDS)));
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err, 'Could not load this. Please try again.')));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const save = async () => {
    const found = Object.fromEntries(
      [
        ...labs.map((row) => [row.key, checkRow(LAB_FIELDS, row)]),
        ...medicines.map((row) => [row.key, checkRow(MEDICINE_FIELDS, row)]),
      ].filter(([, e]) => Object.keys(e).length)
    );
    setErrors(found);
    if (Object.keys(found).length) return setError('Please fix the highlighted fields.');
    setError('');
    setSaving(true);
    try {
      await saveFindings(id, {
        labs: labs.map((row) => toRequest(LAB_FIELDS, row)),
        medicines: medicines.map((row) => toRequest(MEDICINE_FIELDS, row)),
      });
      toast.success('Saved');
      navigate(`/reports/${id}`, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save. Please try again.'));
      setSaving(false);
    }
  };

  return (
    <AppLayout title="Check what we read" actions={<a className="btn btn-outline btn-medium" href={`/reports/${id}`} target="_blank" rel="noreferrer">Open the document</a>}>
      <p className="muted intro">
        A computer read this, and it makes mistakes. Compare every line with the document and correct it. Nothing is used until
        you confirm.
      </p>
      {labs ? (
        <>
          <Rows title="Lab results" fields={LAB_FIELDS} rows={labs} errors={errors} onChange={setLabs} />
          <Rows title="Medicines" fields={MEDICINE_FIELDS} rows={medicines} errors={errors} onChange={setMedicines} />
          {error && <p className="notice-error" role="alert">{error}</p>}
          <div className="form-actions">
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'I have checked this. Save'}</Button>
            <Link to={`/reports/${id}`} className="btn btn-outline btn-medium">Not now</Link>
          </div>
        </>
      ) : error ? (
        <p className="notice-error" role="alert">{error}</p>
      ) : (
        <p className="state">Loading…</p>
      )}
    </AppLayout>
  );
};

export default ReviewFindings;
