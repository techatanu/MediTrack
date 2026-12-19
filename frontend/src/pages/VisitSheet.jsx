import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import Field from '../components/Field';
import HealthCard from '../components/HealthCard';
import { rangeText } from '../components/TrendChart';
import { recordType } from '../constants/records';
import { useSummary } from '../hooks/useSummary';
import { listReports } from '../services/reportsService';
import { formatDate, toDateInput } from '../utils/dates';
import './ReviewFindings.css';

const RECENT_MS = 183 * 24 * 60 * 60 * 1000; // six months
const isRecent = (date) => Date.now() - Date.parse(date) < RECENT_MS;

/** One page to take to the doctor. Print it, or save it as a PDF from the print window. */
const VisitSheet = () => {
  const { person, summary, error } = useSummary();
  const [records, setRecords] = useState([]);
  const [questions, setQuestions] = useState(''); // not saved anywhere
  const id = person?._id;

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    listReports({ profile: id, sort: '-reportDate', limit: 5 })
      .then(({ reports }) => !cancelled && setRecords(reports))
      .catch(() => {});
    return () => {
      cancelled = true;
      setRecords([]);
    };
  }, [id]);

  const outside = summary?.tests.map((t) => ({ ...t, ...t.results.at(-1) })).filter((t) => t.abnormal);
  const medicines = summary?.medicines.filter((m) => isRecent(m.date));

  return (
    <AppLayout
      title={person ? `Doctor visit: ${person.name}` : 'Doctor visit'}
      actions={<Button className="no-print" onClick={() => window.print()} disabled={!summary}><Printer size={18} aria-hidden /> Print or save as PDF</Button>}
    >
      {error && <p className="notice-error" role="alert">Could not load this. Please try again.</p>}
      {!summary && !error && <p className="state">Loading…</p>}
      {summary && (
        <>
          <p className="muted intro">
            Prepared on {formatDate(toDateInput())}, from what {person.relationship === 'self' ? 'I' : 'the family'} entered and checked in MediTrack. Not a medical record.
          </p>
          <section className="card">
            <h2>Health card</h2>
            <HealthCard profile={person} />
          </section>
          <section className="card">
            <h2>Medicines on prescriptions from the last 6 months</h2>
            {medicines.length ? (
              <ul>
                {medicines.map((m, i) => (
                  <li key={i}>{[m.name, m.strength, m.frequency, m.duration].filter(Boolean).join(', ')} <span className="muted">({formatDate(m.date)})</span></li>
                ))}
              </ul>
            ) : <p className="muted">None checked.</p>}
          </section>
          <section className="card">
            <h2>Latest lab results outside their normal range</h2>
            {outside.length ? (
              <ul>
                {outside.map((t) => (
                  <li key={`${t.test}|${t.unit}`}><strong>{t.test}: {t.value} {t.unit}</strong> <span className="muted">(normal {rangeText(t)}, {formatDate(t.date)})</span></li>
                ))}
              </ul>
            ) : <p className="muted">None among the results that were checked.</p>}
          </section>
          <section className="card">
            <h2>Recent records</h2>
            {records.length ? (
              <ul>
                {records.map((r) => (
                  <li key={r._id}>{formatDate(r.reportDate)}: {r.title} <span className="muted">({[recordType(r.category).label, r.doctor?.name].filter(Boolean).join(', ')})</span></li>
                ))}
              </ul>
            ) : <p className="muted">None.</p>}
          </section>
          <section className="card">
            <h2>Questions to ask</h2>
            <div className="no-print">
              <Field label="Your questions, one per line" hint="For this printout only. They are not saved.">
                {(props) => <textarea rows={4} {...props} value={questions} onChange={(e) => setQuestions(e.target.value)} />}
              </Field>
            </div>
            <ul>{questions.split('\n').filter((q) => q.trim()).map((q, i) => <li key={i}>☐ {q}</li>)}</ul>
          </section>
        </>
      )}
    </AppLayout>
  );
};

export default VisitSheet;
