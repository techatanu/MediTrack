import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Stethoscope, Users } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import RecordList from '../components/RecordList';
import VerifyEmailBanner from '../components/VerifyEmailBanner';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { useDoctors } from '../hooks/useDoctors';
import { listReports } from '../services/reportsService';
import './Dashboard.css';

const FirstSteps = ({ family }) => (
  <section className="card">
    <h2>Get started</h2>
    <ol className="steps">
      <li>
        <strong>Add your first prescription</strong>
        <p className="muted">Take a photo or choose a file. It takes about 30 seconds.</p>
        <Link to="/upload" className="btn btn-primary btn-medium">Add a record</Link>
      </li>
      {family && (
        <li>
          <strong>Add your family</strong>
          <p className="muted">Keep records for your parents, partner or children in the same account.</p>
          <Link to="/family" className="btn btn-outline btn-medium">Add family members</Link>
        </li>
      )}
      <li>
        <strong>Save papers from WhatsApp</strong>
        <p className="muted">On Android, install MediTrack from your browser menu. Then open a file in WhatsApp, tap Share and choose MediTrack.</p>
      </li>
    </ol>
  </section>
);

const Dashboard = () => {
  const { user, logout } = useAuth();
  const { enabled, profiles, selected, selectedId } = useFamily();
  const doctors = useDoctors();
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listReports({ limit: 5, ...(selectedId && { profile: selectedId }) })
      .then((found) => !cancelled && setResult(found))
      .catch(() => !cancelled && setResult({ error: true }));
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const counts = [
    { to: '/reports', icon: FileText, count: result?.pagination?.total, label: 'Records' },
    ...(enabled ? [{ to: '/family', icon: Users, count: profiles.length || undefined, label: 'Family profiles' }] : []),
    { to: '/doctors', icon: Stethoscope, count: doctors.length, label: 'Doctors' },
  ];

  return (
    <AppLayout
      title={`Welcome, ${user?.firstName || 'User'}`}
      actions={<Button variant="outline" onClick={logout}>Logout</Button>}
    >
      <VerifyEmailBanner />
      <div className="dash-links">
        {counts.map(({ to, icon: Icon, count, label }) => (
          <Link key={to} to={to} className="dash-link">
            <span className="record-icon"><Icon size={22} aria-hidden /></span>
            <span><strong>{count ?? '–'}</strong> {label}</span>
          </Link>
        ))}
      </div>

      {!result ? (
        <p className="state">Loading…</p>
      ) : result.error ? (
        <p className="notice-error" role="alert">Could not load your records. Please try again.</p>
      ) : result.pagination.total === 0 && !selected ? (
        <FirstSteps family={enabled} />
      ) : (
        <section className="card">
          <div className="card-head">
            <h2>Recently added</h2>
            <Link to="/reports">View all</Link>
          </div>
          {result.reports.length ? (
            <RecordList records={result.reports} />
          ) : (
            <p className="state">No records for {selected.name} yet.</p>
          )}
        </section>
      )}
    </AppLayout>
  );
};

export default Dashboard;
