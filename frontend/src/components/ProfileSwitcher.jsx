import { useFamily } from '../contexts/FamilyContext';

const ProfileSwitcher = () => {
  const { enabled, profiles, selectedId, select } = useFamily();
  if (!enabled || profiles.length < 2) return null;
  return (
    <select
      className="profile-switcher"
      aria-label="Show records for"
      value={selectedId}
      onChange={(e) => select(e.target.value)}
    >
      <option value="">Everyone</option>
      {profiles.map((p) => (
        <option key={p._id} value={p._id}>
          {p.name}
        </option>
      ))}
    </select>
  );
};

export default ProfileSwitcher;
