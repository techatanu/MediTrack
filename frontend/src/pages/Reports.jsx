import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import Field from '../components/Field';
import RecordList from '../components/RecordList';
import { RECORD_TYPES } from '../constants/records';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { useDoctors } from '../hooks/useDoctors';
import { listReports } from '../services/reportsService';
import './Reports.css';

const PAGE_SIZE = 20;
const FILTERS = ['category', 'doctor', 'tag', 'from', 'to'];
const TYPING_PAUSE_MS = 300;

const Reports = () => {
  const { features } = useAuth();
  const { selectedId, selected } = useFamily();
  const doctors = useDoctors();
  // The address holds the search, so Back and reload bring the same results.
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const [text, setText] = useState(params.get('search') ?? '');
  const [result, setResult] = useState({ key: null });
  const [loadingMore, setLoadingMore] = useState(false);
  const active = FILTERS.filter((name) => params.get(name));
  const [showFilters, setShowFilters] = useState(active.length > 0);

  const requestParams = {
    ...Object.fromEntries(new URLSearchParams(query)),
    ...(selectedId && { profile: selectedId }),
    sort: '-reportDate',
    limit: PAGE_SIZE,
  };
  const key = JSON.stringify(requestParams);
  const latest = useRef(key);

  useEffect(() => {
    latest.current = key;
    listReports(JSON.parse(key))
      .then(({ reports, pagination }) => latest.current === key && setResult({ key, reports, pagination }))
      .catch(() => latest.current === key && setResult({ key, error: true }));
  }, [key]);

  const setParam = (name, value) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace: true });

  const typing = useRef();
  useEffect(() => () => clearTimeout(typing.current), []);
  const search = (value) => {
    setText(value);
    clearTimeout(typing.current);
    typing.current = setTimeout(() => setParam('search', value.trim()), TYPING_PAUSE_MS);
  };
  const clearAll = () => {
    clearTimeout(typing.current);
    setText('');
    setParams({}, { replace: true });
  };

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next = await listReports({ ...requestParams, page: result.pagination.page + 1 });
      setResult((old) =>
        old.key === key ? { key, reports: [...old.reports, ...next.reports], pagination: next.pagination } : old
      );
    } catch {
      setResult((old) => ({ ...old, moreFailed: true }));
    } finally {
      setLoadingMore(false);
    }
  };

  const loading = result.key === null;
  const { reports = [], pagination, error } = result;
  const filtering = Boolean(query);
  const filter = (name) => ({ value: params.get(name) ?? '', onChange: (e) => setParam(name, e.target.value) });

  return (
    <AppLayout title={selected ? `${selected.name}’s records` : 'Records'}>
      <div className="search-row" role="search">
        <div className="search-box">
          <Search size={18} aria-hidden />
          <input
            type="search"
            className="form-input"
            aria-label="Search records"
            placeholder={features.records ? 'Search titles, notes and tags' : 'Search records'}
            value={text}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <Button variant="outline" aria-expanded={showFilters} onClick={() => setShowFilters((s) => !s)}>
          <SlidersHorizontal size={18} aria-hidden /> Filters{active.length > 0 && ` (${active.length})`}
        </Button>
      </div>

      {showFilters && (
        <div className="card filters">
          <div className="field-grid">
            <Field label="Type">
              {(props) => (
                <select {...props} {...filter('category')}>
                  <option value="">Any type</option>
                  {RECORD_TYPES.filter((t) => features.records || t.basic).map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Doctor">
              {(props) => (
                <select {...props} {...filter('doctor')}>
                  <option value="">Any doctor</option>
                  {doctors.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                </select>
              )}
            </Field>
            {features.records && (
              <Field label="Tag">
                {(props) => <input type="text" maxLength={30} {...props} {...filter('tag')} />}
              </Field>
            )}
            <Field label="From">{(props) => <input type="date" {...props} {...filter('from')} />}</Field>
            <Field label="To">{(props) => <input type="date" {...props} {...filter('to')} />}</Field>
          </div>
        </div>
      )}

      {loading ? (
        <p className="state">Loading records…</p>
      ) : error ? (
        <p className="notice-error" role="alert">Could not load your records. Please try again.</p>
      ) : reports.length === 0 ? (
        <div className="card state">
          <h2>{filtering ? 'No records match' : 'No records yet'}</h2>
          {filtering ? (
            <Button variant="outline" onClick={clearAll}>Clear search and filters</Button>
          ) : (
            <Link to="/upload" className="btn btn-primary btn-medium">Add your first record</Link>
          )}
        </div>
      ) : (
        <>
          <p className="result-count" role="status">
            {pagination.total} {pagination.total === 1 ? 'record' : 'records'}
          </p>
          <RecordList records={reports} timeline />
          {pagination.page < pagination.pages && (
            <div className="load-more">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Loading…' : result.moreFailed ? 'Could not load. Try again' : 'Show more'}
              </Button>
            </div>
          )}
        </>
      )}
    </AppLayout>
  );
};

export default Reports;
