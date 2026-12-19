import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import { getAccessHistory } from '../services/accountService';
import { deviceName } from '../utils/deviceName';
import './AccessHistory.css';

const ACTIONS = {
  login: 'Logged in',
  'record.view': 'Viewed',
  'record.create': 'Added',
  'record.update': 'Edited',
  'record.delete': 'Deleted a record',
  'file.open': 'Opened a file of',
  'profile.delete': 'Deleted a family profile',
  'share.create': 'Created a share link',
  'share.revoke': 'Turned off a share link',
  'share.open': 'Someone opened your share link',
  'share.file': 'Someone with your share link opened a file of',
  'summary.view': 'Viewed lab results and medicines',
  export: 'Exported all data',
};

const AccessHistory = () => {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getAccessHistory(page)
      .then((found) => !cancelled && setResult(found))
      .catch(() => !cancelled && setResult({ error: true }));
    return () => {
      cancelled = true;
    };
  }, [page]);

  return (
    <AppLayout title="Access history">
      <p className="muted history-intro">Every login, view, download and share on your account, for the last 13 months.</p>
      {!result && <p className="state">Loading…</p>}
      {result?.error && <p className="notice-error" role="alert">Could not load your history. Please try again.</p>}
      {result?.events && (
        <>
          <ul className="card history">
            {result.events.map((e) => (
              <li key={e.id} className={e.via === 'share' ? 'via-share' : undefined}>
                <span>
                  {ACTIONS[e.action] ?? e.action}
                  {e.title && <> <Link to={`/reports/${e.record}`}>{e.title}</Link></>}
                  {e.record && !e.title && e.action !== 'record.delete' && ' a record that was deleted'}
                </span>
                <span className="muted">
                  <time dateTime={e.at}>{new Date(e.at).toLocaleString()}</time> · {deviceName(e.userAgent)}
                </span>
              </li>
            ))}
          </ul>
          {result.pagination.pages > 1 && (
            <div className="history-pages">
              <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</Button>
              <span>Page {page} of {result.pagination.pages}</span>
              <Button variant="outline" disabled={page >= result.pagination.pages} onClick={() => setPage(page + 1)}>Older</Button>
            </div>
          )}
        </>
      )}
    </AppLayout>
  );
};

export default AccessHistory;
