import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import TrendChart, { rangeText } from '../components/TrendChart';
import { useSummary } from '../hooks/useSummary';
import { formatDate } from '../utils/dates';

const Trends = () => {
  const { person, summary, error } = useSummary();
  return (
    <AppLayout title={person ? `${person.name}’s lab results` : 'Lab results'}>
      <p className="muted intro">
        Only results you have checked are shown. “Outside range” compares a value with the range printed on that report. Ask
        your doctor what it means for you.
      </p>
      {error && <p className="notice-error" role="alert">Could not load the results. Please try again.</p>}
      {!summary && !error && <p className="state">Loading…</p>}
      {summary?.tests.length === 0 && (
        <div className="card state">
          <h2>No checked results yet</h2>
          <p>Add a lab report as a PDF, then open it and check the values we found.</p>
          <Link to="/upload" className="btn btn-primary btn-medium">Add a record</Link>
        </div>
      )}
      {summary?.tests.map(({ test, unit, results }) => (
        <section key={`${test}|${unit}`} className="card" aria-label={test}>
          <h2>{test}{unit && <span className="muted"> ({unit})</span>}</h2>
          {results.length > 1 && <TrendChart test={test} unit={unit ?? ''} results={results} />}
          <table className="results-table">
            <thead><tr><th>Date</th><th>Result</th><th>Normal range</th><th>Record</th></tr></thead>
            <tbody>
              {[...results].reverse().map((r, i) => (
                <tr key={i}>
                  <td>{formatDate(r.date)}</td>
                  <td className={r.abnormal ? 'abnormal' : undefined}>{r.value}{r.abnormal && ' (outside range)'}</td>
                  <td>{rangeText(r)}</td>
                  <td><Link to={`/reports/${r.record}`}>{r.title}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </AppLayout>
  );
};

export default Trends;
