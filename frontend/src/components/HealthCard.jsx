/** What a doctor needs in an emergency, as the user wrote it. */
const HealthCard = ({ profile }) => {
  const { emergencyContact: contact } = profile;
  const rows = [
    ['Blood group', profile.bloodGroup],
    ['Allergies', profile.allergies?.join(', ')],
    ['Ongoing conditions', profile.conditions?.join(', ')],
    ['Current medicines', profile.medicines?.join(', ')],
    ['Emergency contact', contact && <>{contact.name}, <a href={`tel:${contact.phone}`}>{contact.phone}</a></>],
  ];
  return (
    <dl className="health-card">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || <span className="muted">Not filled in</span>}</dd>
        </div>
      ))}
    </dl>
  );
};

export default HealthCard;
