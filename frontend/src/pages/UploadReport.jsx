import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Camera, FilePlus2, FileText, Trash2, Upload } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import RecordFields, { checkFields, emptyFields, toRequest } from '../components/RecordFields';
import { ACCEPTED_FILES } from '../constants/records';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { useToast } from '../contexts/ToastContext';
import { useDoctors } from '../hooks/useDoctors';
import { createReport, createReportWithFile } from '../services/reportsService';
import { uploadFile } from '../services/uploadsService';
import { getErrorMessage } from '../utils/api';
import { prepareFile, titleFromName } from '../utils/files';
import { takeSharedFiles } from '../utils/sharedFiles';
import './UploadReport.css';

const MAX_FILES = 20;
let nextKey = 0;
const newKey = () => (nextKey += 1);

const FileButton = ({ icon: Icon, children, onFiles, variant = 'outline', ...input }) => (
  <label className={`btn btn-${variant} btn-medium file-button`}>
    <Icon size={18} aria-hidden /> {children}
    <input
      type="file"
      accept={ACCEPTED_FILES}
      {...input}
      onChange={(e) => {
        onFiles([...e.target.files]);
        e.target.value = ''; // so the same file can be chosen again
      }}
    />
  </label>
);

const Page = ({ page, index, count, busy, onMove, onRemove }) => (
  <li className="page">
    <div className="page-preview">
      {page.preview ? <img src={page.preview} alt={`Page ${index + 1}`} /> : <FileText size={36} aria-hidden />}
    </div>
    <div className="page-info">
      <p title={page.name}>{page.name}</p>
      {page.error && <p className="field-error" role="alert">{page.error}</p>}
      {page.progress !== undefined && !page.error && (
        <progress max="100" value={page.progress} aria-label={`Uploading ${page.name}`} />
      )}
    </div>
    <div className="page-tools">
      <button type="button" className="icon-button" aria-label={`Move page ${index + 1} earlier`} disabled={busy || index === 0} onClick={() => onMove(-1)}>
        <ArrowLeft size={18} aria-hidden />
      </button>
      <button type="button" className="icon-button" aria-label={`Remove page ${index + 1}`} disabled={busy} onClick={onRemove}>
        <Trash2 size={18} aria-hidden />
      </button>
      <button type="button" className="icon-button" aria-label={`Move page ${index + 1} later`} disabled={busy || index === count - 1} onClick={() => onMove(1)}>
        <ArrowRight size={18} aria-hidden />
      </button>
    </div>
  </li>
);

const toPage = (file) => ({
  key: newKey(),
  file,
  name: file.name,
  preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
});

const UploadReport = () => {
  const { features } = useAuth();
  const { profiles, selectedId } = useFamily();
  const doctors = useDoctors();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [drafts, setDrafts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const multiPage = Boolean(features.records);
  const ownProfile = profiles.find((p) => p.relationship === 'self')?._id;

  const changeDraft = useCallback(
    (key, change) =>
      setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...(typeof change === 'function' ? change(d) : change) } : d))),
    []
  );
  const changePage = (draftKey, pageKey, change) =>
    changeDraft(draftKey, (d) => ({ pages: d.pages.map((p) => (p.key === pageKey ? { ...p, ...change } : p)) }));

  // Each file starts as its own draft, or as more pages of `draftKey`.
  const addFiles = useCallback((files, draftKey) => {
    if (!files.length) return;
    const pages = files.map(toPage);
    setDrafts((all) => {
      const room = MAX_FILES - all.reduce((n, d) => n + d.pages.length, 0);
      const added = pages.slice(0, Math.max(0, room));
      if (draftKey) return all.map((d) => (d.key === draftKey ? { ...d, pages: [...d.pages, ...added] } : d));
      return [...all, ...added.map((page) => ({
        key: newKey(), pages: [page], errors: {},
        fields: { ...emptyFields(), title: titleFromName(page.name) },
      }))];
    });
  }, []);
  const total = drafts.reduce((n, d) => n + d.pages.length, 0);
  const choose = (files, draftKey) => {
    if (total + files.length > MAX_FILES) toast.error(`You can add ${MAX_FILES} files at a time. Save these first, then add the rest.`);
    addFiles(files, draftKey);
  };

  // Files shared from another app; see public/sw.js.
  const tookShared = useRef(false);
  const shared = params.get('shared');
  useEffect(() => {
    if (!shared || tookShared.current) return;
    tookShared.current = true;
    takeSharedFiles().then((files) => addFiles(files)).catch(() => {});
  }, [shared, addFiles]);

  // Don't lose chosen files to a stray tap on "back" or "reload".
  useEffect(() => {
    if (!drafts.length) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [drafts.length]);

  const removePage = (draft, page) => {
    if (page.preview) URL.revokeObjectURL(page.preview);
    setDrafts((all) =>
      all
        .map((d) => (d.key === draft.key ? { ...d, pages: d.pages.filter((p) => p.key !== page.key) } : d))
        .filter((d) => d.pages.length)
    );
  };
  const movePage = (draft, index, by) => {
    const pages = [...draft.pages];
    [pages[index], pages[index + by]] = [pages[index + by], pages[index]];
    changeDraft(draft.key, { pages });
  };
  const mergeWithPrevious = (index) =>
    setDrafts((all) => [
      ...all.slice(0, index - 1),
      { ...all[index - 1], pages: [...all[index - 1].pages, ...all[index].pages] },
      ...all.slice(index + 1),
    ]);

  // Uploads one page. Keeps its upload id, so trying again only sends what is missing.
  const sendPage = async (draft, page) => {
    if (page.uploadId) return page.uploadId;
    try {
      changePage(draft.key, page.key, { progress: 0, error: undefined });
      const file = await prepareFile(page.file);
      const { id, duplicateOf } = await uploadFile(file, (progress) => changePage(draft.key, page.key, { progress }));
      changePage(draft.key, page.key, { uploadId: id, progress: 100 });
      if (duplicateOf) toast.success(`You already had “${page.name}” in “${duplicateOf.title}”.`);
      return id;
    } catch (err) {
      const message = err.isAxiosError ? getErrorMessage(err, 'Upload failed. Check your connection and try again.') : err.message;
      changePage(draft.key, page.key, { error: message, progress: undefined });
      return null;
    }
  };

  const saveDraft = async (draft) => {
    const fields = toRequest({ ...draft.fields, profile: draft.fields.profile || selectedId || ownProfile || '' }, features);
    changeDraft(draft.key, { error: undefined });
    try {
      if (multiPage) {
        const uploads = [];
        for (const page of draft.pages) uploads.push(await sendPage(draft, page));
        if (uploads.includes(null)) return null;
        return await createReport({ ...fields, uploads });
      }
      return await createReportWithFile({ ...fields, file: await prepareFile(draft.pages[0].file) });
    } catch (err) {
      // The first try worked but its reply was lost: the record is there.
      if (err.response?.status === 409 && multiPage) return {};
      // The server threw a file away (wrong type, or it never arrived), so send them again.
      const pages = err.response?.status === 400 || err.response?.status === 413
        ? draft.pages.map(({ uploadId: _, progress: __, ...page }) => page)
        : undefined;
      changeDraft(draft.key, {
        error: err.isAxiosError ? getErrorMessage(err, 'Could not save. Please try again.') : err.message,
        ...(pages && { pages }),
      });
      return null;
    }
  };

  const saveAll = async () => {
    const checked = drafts.map((d) => ({ ...d, errors: checkFields(d.fields) }));
    setDrafts(checked);
    if (checked.some((d) => Object.keys(d.errors).length)) {
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setSaving(true);
    const saved = [];
    for (const draft of checked) {
      const record = await saveDraft(draft);
      if (!record) continue;
      saved.push(record);
      draft.pages.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
      setDrafts((all) => all.filter((d) => d.key !== draft.key));
    }
    setSaving(false);
    if (saved.length) toast.success(saved.length === 1 ? 'Record saved' : `${saved.length} records saved`);
    if (saved.length < checked.length) toast.error('Some records were not saved. Details are shown on each one.');
    else navigate(saved.length === 1 && saved[0]._id ? `/reports/${saved[0]._id}` : '/reports');
  };

  return (
    <AppLayout title="Add records">
      <div
        className={`drop-area ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); choose([...e.dataTransfer.files]); }}
      >
        <div className="drop-buttons">
          <FileButton icon={Camera} variant="primary" accept="image/*" capture="environment" disabled={saving} onFiles={(f) => choose(f)}>
            Take a photo
          </FileButton>
          <FileButton icon={Upload} multiple disabled={saving} onFiles={(f) => choose(f)}>
            Choose files
          </FileButton>
        </div>
        <p className="muted">PDF, JPG, PNG or WEBP, up to 10 MB each and {MAX_FILES} at a time. You can also drop files here.</p>
      </div>

      {drafts.map((draft, i) => (
        <section key={draft.key} className="card draft" aria-label={`Record ${i + 1}`}>
          <div className="draft-head">
            <h2>{drafts.length > 1 ? `Record ${i + 1} of ${drafts.length}` : 'New record'}</h2>
            {multiPage && (
              <div className="draft-tools">
                <FileButton icon={Camera} accept="image/*" capture="environment" disabled={saving} onFiles={(f) => choose(f, draft.key)}>
                  Photo of next page
                </FileButton>
                <FileButton icon={FilePlus2} multiple disabled={saving} onFiles={(f) => choose(f, draft.key)}>
                  Add pages
                </FileButton>
                {i > 0 && (
                  <Button variant="outline" disabled={saving} onClick={() => mergeWithPrevious(i)}>
                    Join with record {i}
                  </Button>
                )}
              </div>
            )}
          </div>
          <ol className="pages">
            {draft.pages.map((page, index) => (
              <Page key={page.key} page={page} index={index} count={draft.pages.length} busy={saving}
                onMove={(by) => movePage(draft, index, by)} onRemove={() => removePage(draft, page)} />
            ))}
          </ol>
          <RecordFields
            value={{ ...draft.fields, profile: draft.fields.profile || selectedId || ownProfile || '' }}
            errors={draft.errors}
            doctors={doctors}
            onChange={(fields) => changeDraft(draft.key, { fields })}
          />
          {draft.error && <p className="notice-error" role="alert">{draft.error}</p>}
        </section>
      ))}

      {drafts.length > 0 && (
        <div className="save-bar">
          <Button size="large" onClick={saveAll} disabled={saving}>
            {saving ? 'Saving…' : drafts.length > 1 ? `Save ${drafts.length} records` : 'Save record'}
          </Button>
        </div>
      )}
    </AppLayout>
  );
};

export default UploadReport;
