import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { getErrorMessage } from '../utils/api';
import { saveBlob } from '../utils/files';
import Button from './Button';
import PdfPages from './PdfPages';

const EXTENSIONS = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** One file of a record: preview and download. `getFile` returns its contents as a Blob. */
const RecordPage = ({ heading, fileName, getFile, note }) => {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let url;
    getFile()
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setFile({ blob, url });
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err, 'Could not load this file.')));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
    // getFile is a new function on every render but always means the same file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const download = () => {
    saveBlob(file.blob, `${fileName}.${EXTENSIONS[file.blob.type] ?? 'bin'}`);
    toast.success('Download started');
  };

  return (
    <div className="sheet">
      <div className="sheet-head">
        <h3>{heading}</h3>
        <Button variant="outline" onClick={download} disabled={!file} aria-label={`Download ${heading.toLowerCase()}`}>
          <Download size={18} aria-hidden /> Download
        </Button>
      </div>
      {note}
      {error ? (
        <p className="notice-error" role="alert">{error}</p>
      ) : !file ? (
        <p className="state">Loading…</p>
      ) : file.blob.type === 'application/pdf' ? (
        <PdfPages blob={file.blob} name={heading} />
      ) : (
        <img src={file.url} alt={heading} />
      )}
    </div>
  );
};

export default RecordPage;
