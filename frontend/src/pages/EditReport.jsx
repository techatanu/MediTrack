import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import RecordFields, { checkFields, fieldsOf, toRequest } from '../components/RecordFields';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useDoctors } from '../hooks/useDoctors';
import { getReport, updateReport } from '../services/reportsService';
import { getErrorMessage } from '../utils/api';

const EditReport = () => {
  const { id } = useParams();
  const { features } = useAuth();
  const doctors = useDoctors();
  const toast = useToast();
  const navigate = useNavigate();
  const [fields, setFields] = useState(null);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getReport(id)
      .then((record) => !cancelled && setFields(fieldsOf(record)))
      .catch((err) => !cancelled && setError(getErrorMessage(err, 'Could not load this record.')));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const save = async (e) => {
    e.preventDefault();
    const found = checkFields(fields);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await updateReport(id, toRequest(fields, features));
      toast.success('Changes saved');
      navigate(`/reports/${id}`, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save. Please try again.'));
      setSaving(false);
    }
  };

  return (
    <AppLayout title="Edit record">
      {error && <p className="notice-error" role="alert">{error}</p>}
      {!fields && !error && <p className="state">Loading…</p>}
      {fields && (
        <form className="card" onSubmit={save} noValidate>
          <RecordFields value={fields} onChange={setFields} errors={errors} doctors={doctors} />
          <div className="form-actions">
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
            <Link to={`/reports/${id}`} className="btn btn-outline btn-medium">Cancel</Link>
          </div>
        </form>
      )}
    </AppLayout>
  );
};

export default EditReport;
