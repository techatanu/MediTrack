import { useState } from 'react';
import { BLOOD_GROUPS, RELATIONSHIPS } from '../constants/records';
import { getErrorMessage } from '../utils/api';
import { storedDateInput, toDateInput } from '../utils/dates';
import Button from './Button';
import Field from './Field';

const toLines = (list) => (list ?? []).join('\n');
const fromLines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);

const isChild = (birthday) => {
  if (!birthday) return false;
  const [year, ...rest] = birthday.split('-');
  return toDateInput() < [Number(year) + 18, ...rest].join('-');
};

/** Adds or edits a person and their health card. `profile` is null for a new person. */
const ProfileForm = ({ profile, onSave, onCancel }) => {
  const isSelf = profile?.relationship === 'self';
  const [form, setForm] = useState({
    name: profile?.name ?? '',
    relationship: profile?.relationship ?? 'parent',
    dateOfBirth: storedDateInput(profile?.dateOfBirth),
    bloodGroup: profile?.bloodGroup ?? '',
    allergies: toLines(profile?.allergies),
    conditions: toLines(profile?.conditions),
    medicines: toLines(profile?.medicines),
    contactName: profile?.emergencyContact?.name ?? '',
    contactPhone: profile?.emergencyContact?.phone ?? '',
  });
  const [guardian, setGuardian] = useState(false);
  const child = !isSelf && isChild(form.dateOfBirth);
  const askGuardian = child && !isChild(storedDateInput(profile?.dateOfBirth)); // asked once
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const input = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });

  const save = async (e) => {
    e.preventDefault();
    const halfContact = Boolean(form.contactName.trim()) !== Boolean(form.contactPhone.trim());
    const found = {
      ...(!isSelf && !form.name.trim() && { name: 'Enter a name' }),
      ...(askGuardian && !guardian && { guardian: 'Please confirm this' }),
      ...(halfContact && { contact: 'Enter both a name and a phone number' }),
    };
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await onSave({
        ...(!isSelf && { name: form.name.trim(), relationship: form.relationship }),
        ...(askGuardian && { guardianConsent: guardian }),
        dateOfBirth: form.dateOfBirth || null,
        bloodGroup: form.bloodGroup || null,
        allergies: fromLines(form.allergies),
        conditions: fromLines(form.conditions),
        medicines: fromLines(form.medicines),
        emergencyContact: form.contactName.trim()
          ? { name: form.contactName.trim(), phone: form.contactPhone.trim() }
          : null,
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save. Please try again.'));
      setSaving(false);
    }
  };

  return (
    <form className="card" onSubmit={save} noValidate>
      <h2>{profile ? `${profile.name}’s health card` : 'Add a family member'}</h2>
      <div className="field-grid">
        {!isSelf && (
          <>
            <Field label="Name" error={errors.name}>{(p) => <input type="text" maxLength={100} {...p} {...input('name')} />}</Field>
            <Field label="Relationship to you">
              {(p) => (
                <select {...p} {...input('relationship')}>
                  {RELATIONSHIPS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              )}
            </Field>
          </>
        )}
        <Field label="Date of birth">{(p) => <input type="date" max={toDateInput()} {...p} {...input('dateOfBirth')} />}</Field>
        <Field label="Blood group">
          {(p) => (
            <select {...p} {...input('bloodGroup')}>
              <option value="">Not known</option>
              {BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
            </select>
          )}
        </Field>
        <Field label="Allergies" hint="One per line">{(p) => <textarea rows={2} {...p} {...input('allergies')} />}</Field>
        <Field label="Ongoing conditions" hint="One per line">{(p) => <textarea rows={2} {...p} {...input('conditions')} />}</Field>
        <Field label="Current medicines" hint="One per line">{(p) => <textarea rows={2} {...p} {...input('medicines')} />}</Field>
        <Field label="Emergency contact name" error={errors.contact}>{(p) => <input type="text" maxLength={100} {...p} {...input('contactName')} />}</Field>
        <Field label="Emergency contact phone">{(p) => <input type="tel" maxLength={30} {...p} {...input('contactPhone')} />}</Field>
      </div>
      {askGuardian && (
        <label className="check">
          <input type="checkbox" checked={guardian} onChange={(e) => setGuardian(e.target.checked)} aria-invalid={errors.guardian ? true : undefined} />
          <span>I am this child’s parent or guardian, and I agree to MediTrack keeping their health records.</span>
        </label>
      )}
      {errors.guardian && <p className="field-error">{errors.guardian}</p>}
      {error && <p className="notice-error" role="alert">{error}</p>}
      <div className="form-actions">
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
      </div>
    </form>
  );
};

export default ProfileForm;
