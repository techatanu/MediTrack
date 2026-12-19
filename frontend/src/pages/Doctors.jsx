import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import ConfirmDialog from '../components/ConfirmDialog';
import Field from '../components/Field';
import { useToast } from '../contexts/ToastContext';
import { createDoctor, deleteDoctor, listDoctors, updateDoctor } from '../services/doctorsService';
import { getErrorMessage } from '../utils/api';
import './Doctors.css';

const FIELDS = [
  { name: 'name', label: 'Name', required: true },
  { name: 'specialization', label: 'Specialization', required: true },
  { name: 'hospital', label: 'Hospital or clinic', required: true },
  { name: 'phone', label: 'Phone (optional)', type: 'tel' },
];

const DoctorForm = ({ doctor, onSave, onCancel }) => {
  const [form, setForm] = useState(Object.fromEntries(FIELDS.map((f) => [f.name, doctor?.[f.name] ?? ''])));
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    const missing = FIELDS.filter((f) => f.required && !form[f.name].trim());
    setErrors(Object.fromEntries(missing.map((f) => [f.name, `Enter the ${f.label.toLowerCase()}`])));
    if (missing.length) return;
    setSaving(true);
    try {
      await onSave(form);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save. Please try again.'));
      setSaving(false);
    }
  };

  return (
    <form className="card" onSubmit={save} noValidate>
      <h2>{doctor ? 'Edit doctor' : 'Add a doctor'}</h2>
      <div className="field-grid">
        {FIELDS.map(({ name, label, type = 'text' }) => (
          <Field key={name} label={label} error={errors[name]}>
            {(props) => (
              <input type={type} {...props} value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
            )}
          </Field>
        ))}
      </div>
      {error && <p className="notice-error" role="alert">{error}</p>}
      <div className="form-actions">
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save doctor'}</Button>
        <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
      </div>
    </form>
  );
};

const Doctors = () => {
  const toast = useToast();
  const [doctors, setDoctors] = useState(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // a doctor, 'new' or null
  const [deleting, setDeleting] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listDoctors()
      .then((list) => !cancelled && setDoctors(list))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (form) => {
    if (editing === 'new') await createDoctor(form);
    else await updateDoctor(editing._id, form);
    setDoctors(await listDoctors());
    setEditing(null);
    toast.success('Doctor saved');
  };

  const remove = async () => {
    try {
      await deleteDoctor(deleting._id);
      setDoctors((all) => all.filter((d) => d._id !== deleting._id));
      toast.success('Doctor deleted');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete this doctor.'));
    }
    setDeleting(null);
  };

  const text = search.trim().toLowerCase();
  const shown = (doctors ?? []).filter((d) =>
    [d.name, d.specialization, d.hospital].some((value) => value.toLowerCase().includes(text))
  );

  return (
    <AppLayout
      title="Doctors"
      actions={!editing && <Button onClick={() => setEditing('new')}><Plus size={18} aria-hidden /> Add a doctor</Button>}
    >
      {error && <p className="notice-error" role="alert">Could not load your doctors. Please try again.</p>}
      {!doctors && !error && <p className="state">Loading…</p>}
      {editing && (
        <DoctorForm doctor={editing === 'new' ? null : editing} onSave={save} onCancel={() => setEditing(null)} />
      )}
      {doctors && !editing && (
        <div className="card-stack">
          {doctors.length > 5 && (
            <input type="search" className="form-input" aria-label="Search doctors" placeholder="Search doctors" value={search} onChange={(e) => setSearch(e.target.value)} />
          )}
          {shown.length === 0 ? (
            <p className="card state">{doctors.length ? 'No doctors match.' : 'No doctors yet. Add one to link them to your records.'}</p>
          ) : (
            <ul className="doctor-grid">
              {shown.map((doctor) => (
                <li key={doctor._id} className="card">
                  <h2>{doctor.name}</h2>
                  <p>{doctor.specialization}</p>
                  <p className="muted">{doctor.hospital}</p>
                  {doctor.phone && <p><a href={`tel:${doctor.phone}`}>{doctor.phone}</a></p>}
                  <div className="form-actions">
                    <Button variant="outline" aria-label={`Edit ${doctor.name}`} onClick={() => setEditing(doctor)}>Edit</Button>
                    <Button variant="outline" aria-label={`Delete ${doctor.name}`} onClick={() => setDeleting(doctor)}>Delete</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.name}?`} confirmLabel="Delete" onConfirm={remove} onCancel={() => setDeleting(null)}>
          <p>Records linked to this doctor are kept, without the link.</p>
        </ConfirmDialog>
      )}
    </AppLayout>
  );
};

export default Doctors;
