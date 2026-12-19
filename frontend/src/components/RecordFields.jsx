import { RECORD_TYPES } from '../constants/records';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { parseTags } from '../utils/tags';
import { storedDateInput, toDateInput } from '../utils/dates';
import Field from './Field';

// eslint-disable-next-line react-refresh/only-export-components
export const emptyFields = (profile) => ({
  title: '', category: 'Prescription', reportDate: toDateInput(), doctor: '', profile: profile ?? '',
  tags: '', followUpDate: '', description: '',
});

// eslint-disable-next-line react-refresh/only-export-components
export const fieldsOf = (record) => ({
  title: record.title,
  category: record.category,
  reportDate: storedDateInput(record.reportDate),
  doctor: record.doctor?._id ?? '',
  profile: record.profile ?? '',
  tags: (record.tags ?? []).join(', '),
  followUpDate: storedDateInput(record.followUpDate),
  description: record.description ?? '',
});

// eslint-disable-next-line react-refresh/only-export-components
export const checkFields = ({ title, reportDate, tags }) => ({
  ...(!title.trim() && { title: 'Enter a title' }),
  ...(!reportDate && { reportDate: 'Enter the date on the document' }),
  ...(reportDate > toDateInput() && { reportDate: 'This date is in the future' }),
  ...(parseTags(tags).length > 10 && { tags: 'Use up to 10 tags' }),
  ...(parseTags(tags).some((t) => t.length > 30) && { tags: 'Keep each tag under 30 characters' }),
});

/** What the API expects. Older servers get only the fields they know. */
// eslint-disable-next-line react-refresh/only-export-components
export const toRequest = ({ tags, profile, followUpDate, ...basic }, features) => ({
  ...basic,
  title: basic.title.trim(),
  ...(features.records && {
    tags: parseTags(tags),
    followUpDate: followUpDate || null,
    ...(profile && { profile }),
  }),
});

/** The inputs for a record's details, shared by the add and edit screens. */
const RecordFields = ({ value, onChange, errors = {}, doctors }) => {
  const { features } = useAuth();
  const { profiles } = useFamily();
  const input = (name) => ({
    value: value[name],
    onChange: (e) => onChange({ ...value, [name]: e.target.value }),
  });
  const types = RECORD_TYPES.filter((t) => features.records || t.basic);

  return (
    <div className="field-grid">
      <div className="wide">
        <Field label="Title" error={errors.title}>
          {(props) => <input type="text" maxLength={200} {...props} {...input('title')} />}
        </Field>
      </div>
      <Field label="Type">
        {(props) => (
          <select {...props} {...input('category')}>
            {types.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Date on the document" error={errors.reportDate}>
        {(props) => <input type="date" max={toDateInput()} {...props} {...input('reportDate')} />}
      </Field>
      {profiles.length > 1 && (
        <Field label="Who is it for?">
          {(props) => (
            <select {...props} {...input('profile')}>
              {profiles.map((p) => (
                <option key={p._id} value={p._id}>{p.name}</option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field label="Doctor (optional)">
        {(props) => (
          <select {...props} {...input('doctor')}>
            <option value="">No doctor</option>
            {doctors.map((d) => (
              <option key={d._id} value={d._id}>{d.name} ({d.specialization})</option>
            ))}
          </select>
        )}
      </Field>
      {features.records && (
        <>
          <Field label="Tags (optional)" hint="Separate with commas, like: diabetes, yearly" error={errors.tags}>
            {(props) => <input type="text" {...props} {...input('tags')} />}
          </Field>
          <Field label="Follow-up date (optional)">
            {(props) => <input type="date" {...props} {...input('followUpDate')} />}
          </Field>
        </>
      )}
      <div className="wide">
        <Field label="Notes (optional)">
          {(props) => <textarea rows={2} maxLength={5000} {...props} {...input('description')} />}
        </Field>
      </div>
    </div>
  );
};

export default RecordFields;
