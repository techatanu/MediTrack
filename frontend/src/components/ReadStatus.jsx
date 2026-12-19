import { useState } from 'react';
import { useToast } from '../contexts/ToastContext';
import { retryReportFile } from '../services/reportsService';
import { getErrorMessage } from '../utils/api';

const PROBLEMS = {
  password: 'This PDF is locked with a password, so search can’t look inside it.',
  damaged: 'The text of this PDF could not be read, so search can’t look inside it.',
  unavailable: 'This file could not be read just now, so search can’t look inside it yet.',
};

/** Whether the text inside a PDF has been read for search. Says nothing when it has. */
const ReadStatus = ({ recordId, file }) => {
  const toast = useToast();
  const [status, setStatus] = useState(file.status);

  const retry = async () => {
    try {
      await retryReportFile(recordId, file.id);
      setStatus('processing');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not try again. Please try later.'));
    }
  };

  if (status === 'processing') return <p className="muted" role="status">Reading the text for search…</p>;
  if (status !== 'failed') return null;
  return (
    <p className="muted">
      {PROBLEMS[file.problem] ?? PROBLEMS.damaged}{' '}
      <button type="button" className="link-button" onClick={retry}>Try again</button>
    </p>
  );
};

export default ReadStatus;
