import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { getErrorMessage } from '../utils/api';
import Button from './Button';

const EXTENSIONS = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** One page of a record: preview and download. `getLink` returns a fresh short-lived link. */
const RecordPage = ({ heading, fileName, getLink }) => {
  const toast = useToast();
  const [link, setLink] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let objectUrl;
    (async () => {
      const found = await getLink();
      let src = found.url;
      if (found.mimeType === 'application/pdf') {
        // Storage may send PDFs as downloads; from memory they always open in the page.
        try {
          const blob = await (await fetch(found.url)).blob();
          objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
          src = objectUrl;
        } catch {
          // fall back to the link itself
        }
      }
      if (cancelled) URL.revokeObjectURL(objectUrl);
      else setLink({ ...found, src });
    })().catch((err) => !cancelled && setError(getErrorMessage(err, 'Could not load this file.')));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // getLink is a new function on every render but always means the same page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const download = async () => {
    setBusy(true);
    try {
      const { url, mimeType } = await getLink(); // the first link may have expired by now
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`status ${response.status}`);
        const href = URL.createObjectURL(await response.blob());
        const anchor = document.createElement('a');
        anchor.href = href;
        anchor.download = `${fileName}.${EXTENSIONS[mimeType] ?? 'bin'}`;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(href), 10_000);
      } catch {
        window.open(url, '_blank', 'noopener');
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not download this file.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sheet">
      <div className="sheet-head">
        <h3>{heading}</h3>
        <Button variant="outline" onClick={download} disabled={busy} aria-label={`Download ${heading.toLowerCase()}`}>
          <Download size={18} aria-hidden /> {busy ? 'Downloading…' : 'Download'}
        </Button>
      </div>
      {error ? (
        <p className="notice-error" role="alert">{error}</p>
      ) : !link ? (
        <p className="state">Loading…</p>
      ) : link.mimeType === 'application/pdf' ? (
        <iframe src={link.src} title={heading} />
      ) : (
        <img src={link.src} alt={heading} />
      )}
    </div>
  );
};

export default RecordPage;
