import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import ConfirmDialog from '../components/ConfirmDialog';
import HealthCard from '../components/HealthCard';
import ProfileForm from '../components/ProfileForm';
import { MAX_PROFILES, RELATIONSHIPS } from '../constants/records';
import { useFamily } from '../contexts/FamilyContext';
import { useToast } from '../contexts/ToastContext';
import { createProfile, deleteProfile, updateProfile } from '../services/profilesService';
import { getErrorMessage } from '../utils/api';
import './Family.css';

const relationshipLabel = (value) =>
  value === 'self' ? 'You' : RELATIONSHIPS.find((r) => r.value === value)?.label;

const Family = () => {
  const { enabled, profiles, reload, select } = useFamily();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null); // a profile, 'new' or null
  const [deleting, setDeleting] = useState(null);

  const save = async (fields) => {
    if (editing === 'new') {
      // A new person has nothing to clear, so leave out what wasn't filled in.
      await createProfile(Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null)));
    } else {
      await updateProfile(editing._id, fields);
    }
    await reload();
    setEditing(null);
    toast.success('Saved');
  };

  const remove = async () => {
    try {
      await deleteProfile(deleting._id);
      toast.success(`${deleting.name}’s profile and records were deleted`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete everything. Please try again.'));
    }
    setDeleting(null);
    await reload().catch(() => {});
  };

  if (!enabled) {
    return (
      <AppLayout title="Family">
        <p className="state">Family profiles are not available yet.</p>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="Family"
      actions={
        !editing && profiles.length < MAX_PROFILES && (
          <Button onClick={() => setEditing('new')}><Plus size={18} aria-hidden /> Add a family member</Button>
        )
      }
    >
      {editing ? (
        <ProfileForm profile={editing === 'new' ? null : editing} onSave={save} onCancel={() => setEditing(null)} />
      ) : (
        <div className="family-grid">
          {profiles.map((profile) => (
            <section key={profile._id} className="card" aria-label={profile.name}>
              <h2>{profile.name}</h2>
              <p className="muted">{relationshipLabel(profile.relationship)}</p>
              <HealthCard profile={profile} />
              <div className="form-actions">
                <Button variant="outline" onClick={() => { select(profile._id); navigate('/reports'); }}>Records</Button>
                <Link to={`/share?card=${profile._id}`} className="btn btn-outline btn-medium" aria-label={`Share ${profile.name}’s health card`}>Share</Link>
                <Button variant="outline" aria-label={`Edit ${profile.name}`} onClick={() => setEditing(profile)}>Edit</Button>
                {profile.relationship !== 'self' && (
                  <Button variant="outline" aria-label={`Delete ${profile.name}`} onClick={() => setDeleting(profile)}>Delete</Button>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.name}?`} confirmLabel="Delete everything" onConfirm={remove} onCancel={() => setDeleting(null)}>
          <p>This deletes the profile, all of its records and their files. This cannot be undone.</p>
        </ConfirmDialog>
      )}
    </AppLayout>
  );
};

export default Family;
