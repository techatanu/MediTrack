import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Share2, Trash2 } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import ConfirmDialog from '../components/ConfirmDialog';
import RecordPage from '../components/RecordPage';
import ReadStatus from '../components/ReadStatus';
import { recordType } from '../constants/records';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { useToast } from '../contexts/ToastContext';
import { deleteReport, downloadReportFile, getReport } from '../services/reportsService';
import { getErrorMessage } from '../utils/api';
import { formatDate } from '../utils/dates';
import './ViewReport.css';

const ViewReport = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { features } = useAuth();
  const { profiles, nameOf } = useFamily();
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getReport(id)
      .then((found) => !cancelled && setRecord(found))
      .catch((err) => !cancelled && setError(getErrorMessage(err, 'Could not load this record.')));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const remove = async () => {
    try {
      await deleteReport(id);
      toast.success('Record deleted');
      navigate('/reports', { replace: true });
    } catch (err) {
      setConfirming(false);
      toast.error(getErrorMessage(err, 'Could not delete this record.'));
    }
  };

  if (!record) {
    return (
      <AppLayout title="Record">
        {error ? <p className="notice-error" role="alert">{error}</p> : <p className="state">Loading…</p>}
      </AppLayout>
    );
  }

  // Older servers describe a single file, without ids.
  const pages = record.files ?? (record.file || record.fileUrl ? [{}] : []);
  const details = [
    ['Type', recordType(record.category).label],
    ['Date', formatDate(record.reportDate)],
    ['For', profiles.length > 1 && nameOf(record.profile)],
    ['Doctor', record.doctor && [record.doctor.name, record.doctor.specialization, record.doctor.hospital].filter(Boolean).join(', ')],
    ['Follow-up', record.followUpDate && formatDate(record.followUpDate)],
    ['Tags', record.tags?.length > 0 && record.tags.map((t) => <Link key={t} className="tag" to={`/reports?tag=${encodeURIComponent(t)}`}>{t}</Link>)],
    ['Notes', record.description],
  ].filter(([, value]) => value);

  return (
    <AppLayout
      title={record.title}
      actions={
        <>
          <Link to={`/reports/${id}/edit`} className="btn btn-outline btn-medium"><Pencil size={18} aria-hidden /> Edit</Link>
          {features.records && (
            <Link to={`/share?record=${id}`} className="btn btn-outline btn-medium"><Share2 size={18} aria-hidden /> Share</Link>
          )}
          <Button variant="danger" onClick={() => setConfirming(true)}><Trash2 size={18} aria-hidden /> Delete</Button>
        </>
      }
    >
      {record.needsReview && (
        <p className="card review-note">
          <span>We found lab results or medicines in this record. Check them to use them in charts.</span>
          <Link to={`/reports/${id}/review`} className="btn btn-primary btn-medium">Check them</Link>
        </p>
      )}
      <div className="record-view">
        <section className="card" aria-label="Details">
          <dl className="details">
            {details.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="card record-files" aria-label="Files">
          {pages.length === 0 && <p className="state">No file attached.</p>}
          {pages.map((page, i) => (
            <RecordPage
              key={page.id ?? i}
              heading={pages.length > 1 ? `Page ${i + 1} of ${pages.length}` : 'File'}
              fileName={`${record.title}${pages.length > 1 ? ` ${i + 1}` : ''}`}
              getFile={() => downloadReportFile(id, page.id)}
              note={page.id && <ReadStatus recordId={id} file={page} />}
            />
          ))}
        </section>
      </div>
      {confirming && (
        <ConfirmDialog title="Delete this record?" confirmLabel="Delete" onConfirm={remove} onCancel={() => setConfirming(false)}>
          <p>“{record.title}” and its files will be deleted. This cannot be undone.</p>
        </ConfirmDialog>
      )}
    </AppLayout>
  );
};

export default ViewReport;
