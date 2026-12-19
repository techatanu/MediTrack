import { Link } from 'react-router-dom';
import { recordType } from '../constants/records';
import { useFamily } from '../contexts/FamilyContext';
import { formatDate, formatMonth } from '../utils/dates';
import './RecordList.css';

const RecordRow = ({ record }) => {
  const { profiles, selected, nameOf } = useFamily();
  const { icon: Icon, label } = recordType(record.category);
  const details = [
    label,
    !selected && profiles.length > 1 && nameOf(record.profile),
    record.doctor?.name,
    record.files?.length > 1 && `${record.files.length} pages`,
  ].filter(Boolean);
  return (
    <Link to={`/reports/${record._id}`} className="record-row">
      <span className="record-icon"><Icon size={22} aria-hidden /></span>
      <span className="record-text">
        <strong>{record.title}</strong>
        <span>{details.join(' · ')}</span>
      </span>
      <time dateTime={record.reportDate}>{formatDate(record.reportDate)}</time>
    </Link>
  );
};

/** Records as links. With `timeline`, grouped under a heading for each month. */
const RecordList = ({ records, timeline = false }) => {
  const groups = [];
  for (const record of records) {
    const month = timeline ? formatMonth(record.reportDate) : '';
    if (groups.at(-1)?.month !== month) groups.push({ month, records: [] });
    groups.at(-1).records.push(record);
  }
  return groups.map((group) => (
    <section key={group.month}>
      {group.month && <h2 className="record-month">{group.month}</h2>}
      <ul>
        {group.records.map((record) => (
          <li key={record._id}><RecordRow record={record} /></li>
        ))}
      </ul>
    </section>
  ));
};

export default RecordList;
