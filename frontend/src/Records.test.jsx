// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { FamilyProvider } from './contexts/FamilyContext';
import { ToastProvider } from './contexts/ToastContext';
import api from './utils/api';
import { clearSession } from './utils/session';

const originalAdapter = api.defaults.adapter;
const reply = (config, status, data) => {
  const response = { status, data, statusText: '', headers: {}, config };
  if (status < 400) return Promise.resolve(response);
  return Promise.reject(Object.assign(new Error(`status ${status}`), { response, config, isAxiosError: true }));
};
const self = { _id: 'p-self', name: 'Asha Rao', relationship: 'self', bloodGroup: 'O+' };
const mother = { _id: 'p-mum', name: 'Meena', relationship: 'parent', allergies: ['Penicillin'] };
const record = {
  _id: 'r1', title: 'Blood test', category: 'Lab', reportDate: '2026-03-05T00:00:00.000Z', profile: 'p-mum',
  tags: ['sugar'], description: 'Fasting', doctor: null, files: [{ id: 'f1', mimeType: 'image/png' }, { id: 'f2', mimeType: 'image/png' }],
};
const page = (reports, extra) => ({ data: reports, pagination: { total: reports.length, page: 1, pages: 1, limit: 20, ...extra } });

let calls;
// Opens a page as a signed-in user. `handlers` maps "method url" to a reply.
const open = (path, handlers = {}, features = { records: true }) => {
  localStorage.setItem('hasSession', '1');
  const defaults = {
    'post /users/refresh': (c) => reply(c, 200, { data: { user: { firstName: 'Asha', emailVerified: true }, token: 't', features } }),
    'get /profiles': (c) => reply(c, 200, { data: [self, mother] }),
    'get /doctors': (c) => reply(c, 200, { data: [{ _id: 'd1', name: 'Dr. Sen', specialization: 'GP', hospital: 'City' }] }),
    'get /reports': (c) => reply(c, 200, page([record])),
    'get /reports/r1': (c) => reply(c, 200, { data: record }),
  };
  api.defaults.adapter = vi.fn((c) => {
    const key = `${c.method} ${c.url}`;
    calls.push({ key, params: c.params, body: typeof c.data === 'string' ? JSON.parse(c.data) : c.data });
    return (handlers[key] ?? defaults[key] ?? (() => new Promise(() => {})))(c);
  });
  window.history.pushState({}, '', path);
  render(
    <BrowserRouter><AuthProvider><FamilyProvider><ToastProvider><App /></ToastProvider></FamilyProvider></AuthProvider></BrowserRouter>
  );
};
const sent = (key) => calls.filter((c) => c.key === key);
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const file = (name, type_ = 'application/pdf') => new File(['%PDF-1.4 test'], name, { type: type_ });

let store;
beforeEach(() => {
  calls = [];
  localStorage.clear();
  clearSession();
  store = vi.spyOn(axios, 'post').mockResolvedValue({});
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  HTMLDialogElement.prototype.showModal ??= function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close ??= function close() { this.open = false; };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  api.defaults.adapter = originalAdapter;
});

describe('adding records', () => {
  let nextId;
  const target = (c) => {
    nextId += 1;
    return reply(c, 201, { data: [{ id: `u${nextId}`, url: 'https://storage.example/up', fields: { signature: 's' }, duplicateOf: null }] });
  };
  const uploads = (more) => ({
    'post /uploads': target,
    'post /reports': (c) => reply(c, 201, { data: { ...record, _id: 'new' } }),
    ...more,
  });
  const choose = async (files, label = /Choose files/) =>
    fireEvent.change(await screen.findByLabelText(label), { target: { files } });
  beforeEach(() => { nextId = 0; });

  it('makes one draft per file, with a title and today’s date', async () => {
    open('/upload', uploads());
    await choose([file('blood_test-march.pdf'), file('x.pdf')]);
    const titles = screen.getAllByLabelText('Title').map((i) => i.value);
    expect(titles).toEqual(['blood test march', 'x']);
    expect(screen.getAllByLabelText('Date on the document')[0].value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sent('post /uploads')).toHaveLength(0);
  });

  it('joins files into one record and sends the pages in the chosen order', async () => {
    open('/upload', uploads());
    await choose([file('one.pdf'), file('two.pdf'), file('three.pdf')]);
    click('Join with record 2');
    click('Join with record 1');
    click('Move page 3 earlier');
    click('Save record');
    await waitFor(() => expect(sent('post /reports')).toHaveLength(1));
    expect(store.mock.calls.map(([, form]) => form.get('file').name)).toEqual(['one.pdf', 'three.pdf', 'two.pdf']);
    expect(sent('post /reports')[0].body).toMatchObject({ title: 'one', uploads: ['u1', 'u2', 'u3'], profile: 'p-self' });
    await waitFor(() => expect(window.location.pathname).toBe('/reports/new'));
  });

  it('never sends our access token to storage', async () => {
    open('/upload', uploads());
    await choose([file('a.pdf')]);
    click('Save record');
    await waitFor(() => expect(store).toHaveBeenCalled());
    const [url, form, config] = store.mock.calls[0];
    expect(url).toBe('https://storage.example/up');
    expect([...form.keys()]).toEqual(['signature', 'file']);
    expect(config.headers).toBeUndefined();
  });

  it('shows a failure on its own file, saves the rest, and sends only what is missing on retry', async () => {
    open('/upload', uploads());
    const refused = Object.assign(new Error('no'), { isAxiosError: true, response: { status: 400, data: {} } });
    store.mockImplementation(async (_, form) => {
      if (form.get('file').name === 'bad.pdf') throw refused;
      return {};
    });
    await choose([file('good.pdf'), file('bad.pdf')]);
    click('Save 2 records');
    expect(await screen.findByText(/Some records were not saved/)).toBeTruthy();
    expect(sent('post /reports')).toHaveLength(1);
    expect(screen.getAllByLabelText('Title').map((i) => i.value)).toEqual(['bad']);

    store.mockResolvedValue({});
    click('Save record');
    await waitFor(() => expect(sent('post /reports')).toHaveLength(2));
    expect(store.mock.calls.filter(([, f]) => f.get('file').name === 'good.pdf')).toHaveLength(1);
  });

  it('retries when the connection drops', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 200 });
    try {
      open('/upload', uploads());
      store.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { isAxiosError: true }));
      await choose([file('a.pdf')]);
      click('Save record');
      await waitFor(() => expect(sent('post /reports')).toHaveLength(1), { timeout: 4000 });
      expect(store).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('treats "already saved" as saved, after a lost reply', async () => {
    open('/upload', uploads({ 'post /reports': (c) => reply(c, 409, { error: { message: 'already saved' } }) }));
    await choose([file('a.pdf')]);
    click('Save record');
    await waitFor(() => expect(window.location.pathname).toBe('/reports'));
  });

  it('checks the details before uploading anything', async () => {
    open('/upload', uploads());
    await choose([file('a.pdf')]);
    type('Title', ' ');
    type('Date on the document', '2999-01-01');
    click('Save record');
    expect(await screen.findByText('Enter a title')).toBeTruthy();
    expect(screen.getByText('This date is in the future')).toBeTruthy();
    expect(screen.getByLabelText('Title').getAttribute('aria-invalid')).toBe('true');
    expect(sent('post /uploads')).toHaveLength(0);
  });

  it('refuses a file type on the device', async () => {
    open('/upload', uploads());
    await choose([file('notes.docx', 'application/msword')]);
    click('Save record');
    expect(await screen.findByText(/Only PDF, JPG, PNG or WEBP/)).toBeTruthy();
    expect(sent('post /uploads')).toHaveLength(0);
  });

  it('on an older server, sends one file with the form and hides what it can’t do', async () => {
    open('/upload', { 'post /reports': (c) => reply(c, 201, { data: { _id: 'new' } }) }, null);
    await choose([file('a.pdf'), file('b.pdf')]);
    expect(screen.queryByText(/Add pages/)).toBeNull();
    expect(screen.queryByLabelText(/Tags/)).toBeNull();
    expect(within(screen.getAllByLabelText('Type')[0]).getAllByRole('option')).toHaveLength(2);
    click('Save 2 records');
    await waitFor(() => expect(sent('post /reports')).toHaveLength(2));
    expect(sent('post /reports')[0].body.get('image')).toBeInstanceOf(File);
    expect(sent('get /profiles')).toHaveLength(0);
  });
});

describe('finding records', () => {
  it('groups by month and filters through the address', async () => {
    open('/reports');
    expect(await screen.findByRole('heading', { name: 'March 2026' })).toBeTruthy();
    expect(screen.getByText(/Lab report · Meena · 2 pages/)).toBeTruthy();
    click(/Filters/);
    type('Type', 'Lab');
    type('From', '2026-01-01');
    fireEvent.change(screen.getByLabelText('Search records'), { target: { value: 'blood' } });
    await waitFor(() =>
      expect(sent('get /reports').at(-1).params).toMatchObject({ category: 'Lab', from: '2026-01-01', search: 'blood', sort: '-reportDate' })
    );
    expect(window.location.search).toContain('category=Lab');
  });

  it('loads more without losing what is shown', async () => {
    const second = { ...record, _id: 'r2', title: 'Older test' };
    open('/reports', {
      'get /reports': (c) =>
        reply(c, 200, c.params.page === 2 ? page([second], { total: 2, page: 2, pages: 2 }) : page([record], { total: 2, pages: 2 })),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Older test')).toBeTruthy();
    expect(screen.getByText('Blood test')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('switching person filters the screen and is remembered by id only', async () => {
    open('/reports');
    fireEvent.change(await screen.findByLabelText('Show records for'), { target: { value: 'p-mum' } });
    expect(await screen.findByRole('heading', { name: 'Meena’s records' })).toBeTruthy();
    await waitFor(() => expect(sent('get /reports').at(-1).params.profile).toBe('p-mum'));
    expect(JSON.stringify({ ...localStorage })).not.toContain('Meena');
  });

  it('offers a way out when nothing matches', async () => {
    open('/reports?search=zzz', { 'get /reports': (c) => reply(c, 200, page(c.params.search ? [] : [record])) });
    fireEvent.click(await screen.findByRole('button', { name: 'Clear search and filters' }));
    expect(await screen.findByText('Blood test')).toBeTruthy();
  });
});

describe('one record', () => {
  const links = {
    'get /reports/r1/files/f1': (c) => reply(c, 200, { data: { url: 'https://files.example/1', mimeType: 'image/png' } }),
    'get /reports/r1/files/f2': (c) => reply(c, 200, { data: { url: 'https://files.example/2', mimeType: 'image/png' } }),
  };
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('image'))));
  afterEach(() => vi.unstubAllGlobals());

  it('shows every page', async () => {
    open('/reports/r1', links);
    expect(await screen.findByAltText('Page 1 of 2')).toBeTruthy();
    expect(await screen.findByAltText('Page 2 of 2')).toBeTruthy();
    expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual(['https://files.example/1', 'https://files.example/2']);
  });

  it('shows when a file could not be read, and tries again', async () => {
    const files = [{ id: 'f1', mimeType: 'application/pdf', status: 'failed', problem: 'damaged' }, { id: 'f2', mimeType: 'application/pdf', status: 'failed', problem: 'password' }];
    open('/reports/r1', { ...links, 'get /reports/r1': (c) => reply(c, 200, { data: { ...record, files } }), 'post /reports/r1/files/f1/retry': (c) => reply(c, 202, '') });
    expect(await screen.findByText(/locked with a password/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]);
    expect(await screen.findByText(/Reading the text/)).toBeTruthy();
    expect(sent('post /reports/r1/files/f1/retry')).toHaveLength(1);
  });

  it('edits the details', async () => {
    open('/reports/r1/edit', { ...links, 'put /reports/r1': (c) => reply(c, 200, { data: record }) });
    expect((await screen.findByLabelText('Title')).value).toBe('Blood test');
    expect(screen.getByLabelText('Date on the document').value).toBe('2026-03-05');
    type('Tags (optional)', 'Sugar, yearly, sugar');
    type('Notes (optional)', '');
    click('Save changes');
    await waitFor(() => expect(window.location.pathname).toBe('/reports/r1'));
    expect(sent('put /reports/r1')[0].body).toMatchObject({
      title: 'Blood test', tags: ['sugar', 'yearly'], description: '', profile: 'p-mum', followUpDate: null, doctor: '',
    });
  });

  it('asks before deleting', async () => {
    open('/reports/r1', { ...links, 'delete /reports/r1': (c) => reply(c, 204, '') });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this record?' });
    expect(sent('delete /reports/r1')).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(window.location.pathname).toBe('/reports'));
    expect(await screen.findByText('Record deleted')).toBeTruthy();
  });
});

describe('family', () => {
  it('adds a person, sending only what was filled in', async () => {
    open('/family', { 'post /profiles': (c) => reply(c, 201, { data: mother }) });
    expect(await screen.findByText('Penicillin')).toBeTruthy();
    click('Add a family member');
    click('Save');
    expect(await screen.findByText('Enter a name')).toBeTruthy();
    type('Name', 'Ravi');
    type('Allergies', 'Dust\n\n Nuts ');
    click('Save');
    await waitFor(() => expect(sent('post /profiles')).toHaveLength(1));
    const { body } = sent('post /profiles')[0];
    expect(body).toMatchObject({ name: 'Ravi', relationship: 'parent', allergies: ['Dust', 'Nuts'] });
    expect(body).not.toHaveProperty('emergencyContact');
  });

  it('asks before deleting a person, and never offers to delete you', async () => {
    open('/family', { 'delete /profiles/p-mum': (c) => reply(c, 204, '') });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Meena' }));
    expect(screen.queryByRole('button', { name: 'Delete Asha Rao' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete everything' }));
    await waitFor(() => expect(sent('delete /profiles/p-mum')).toHaveLength(1));
  });
});

describe('lab results and medicines', () => {
  const found = {
    labs: [{ test: 'TSH', value: 6.8, unit: 'mIU/L', low: 0.4, high: 4.2, page: 1, sure: true }, { test: 'HbA1c', value: 7, unit: null, low: null, high: null, page: 1, sure: false }],
    medicines: [{ name: 'Metformin', strength: '500 mg', frequency: '1-0-1', duration: null, page: 1, sure: true }],
  };

  it('lets the user correct what was read before it is saved', async () => {
    open('/reports/r1/review', {
      'get /reports/r1/findings': (c) => reply(c, 200, { data: { status: 'needs-review', found, labs: [], medicines: [] } }),
      'put /reports/r1/findings': (c) => reply(c, 200, { data: {} }),
    });
    const first = within(await screen.findByRole('group', { name: 'Lab results, row 1' }));
    expect(screen.getAllByText(/check this one carefully/)).toHaveLength(1);
    fireEvent.change(first.getByLabelText('Result'), { target: { value: '8,6' } });
    click('Remove row 2 of lab results');
    click(/I have checked this/);
    expect(await screen.findByText('Use a number')).toBeTruthy();
    expect(sent('put /reports/r1/findings')).toHaveLength(0);

    fireEvent.change(first.getByLabelText('Result'), { target: { value: '8.6' } });
    click(/I have checked this/);
    await waitFor(() => expect(window.location.pathname).toBe('/reports/r1'));
    expect(sent('put /reports/r1/findings')[0].body).toEqual({
      labs: [{ test: 'TSH', value: 8.6, unit: 'mIU/L', low: 0.4, high: 4.2, page: 1 }],
      medicines: [{ name: 'Metformin', strength: '500 mg', frequency: '1-0-1', page: 1 }],
    });
  });

  const result = (date, value, abnormal) => ({ value, low: 0.4, high: 4.2, abnormal, record: 'r1', title: 'Thyroid', date });
  const summary = {
    tests: [{ test: 'TSH', unit: 'mIU/L', results: [result('2025-01-01', 3, false), result('2026-01-01', 8.6, true)] }],
    medicines: [{ name: 'Thyroxine', strength: '50 mcg', date: new Date().toISOString(), record: 'r1' }, { name: 'Oldicine', date: '2020-01-01', record: 'r1' }],
  };

  it('charts results with a table of every value', async () => {
    open('/trends', { 'get /summary': (c) => reply(c, 200, { data: summary }) });
    expect(await screen.findByRole('img', { name: /TSH over time/ })).toBeTruthy();
    expect(screen.getByText('8.6 (outside range)')).toBeTruthy();
    expect(screen.getAllByText('0.4 to 4.2')).toHaveLength(2);
    expect(sent('get /summary')[0].params).toEqual({ profile: 'p-self' });
  });

  it('puts recent medicines, unusual results and questions on one page for the doctor', async () => {
    open('/visit', { 'get /summary': (c) => reply(c, 200, { data: summary }) });
    expect(await screen.findByText(/Thyroxine, 50 mcg/)).toBeTruthy();
    expect(screen.queryByText(/Oldicine/)).toBeNull();
    expect(screen.getByText('TSH: 8.6 mIU/L')).toBeTruthy();
    type('Your questions, one per line', 'Can I stop?\n');
    expect(screen.getByText('☐ Can I stop?')).toBeTruthy();
  });
});

describe('privacy', () => {
  const withConsent = (needsConsent) => ({
    'post /users/refresh': (c) =>
      reply(c, 200, { data: { user: { firstName: 'Asha', emailVerified: true, needsConsent }, token: 't', features: { records: true, privacy: true } } }),
  });

  it('asks people from before the notice once, and lets them leave without agreeing', async () => {
    open('/dashboard', { ...withConsent(true), 'post /users/consents': (c) => reply(c, 204, '') });
    expect(await screen.findByRole('heading', { name: 'Our privacy notice' })).toBeTruthy();
    expect(sent('get /reports')).toHaveLength(0);
    expect(screen.getByRole('link', { name: /export or delete/ }).getAttribute('href')).toBe('/profile');
    click('I have read it and agree');
    expect(await screen.findByRole('heading', { name: 'Welcome, Asha' })).toBeTruthy();
    expect(sent('post /users/consents')[0].body).toEqual({ privacyVersion: '2026-12' });
  });

  it('deletes the account after the password and a warning', async () => {
    open('/profile', {
      ...withConsent(false),
      'get /users/profile': (c) => reply(c, 200, { data: { firstName: 'Asha', twoFactorEnabled: false } }),
      'get /users/storage': (c) => reply(c, 200, { data: { used: 3 * 1024 * 1024, limit: 500 * 1024 * 1024 } }),
      'post /users/delete-account': (c) => reply(c, 204, ''),
      'post /users/logout': (c) => reply(c, 204, ''),
    });
    expect(await screen.findByText('You are using 3 MB of 500 MB.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete account' }).disabled).toBe(true);
    type('Password, to export or delete', 'my-password');
    click('Delete account');
    expect(sent('post /users/delete-account')).toHaveLength(0);
    click('Delete everything');
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(sent('post /users/delete-account')[0].body).toEqual({ currentPassword: 'my-password' });
  });

  it('shows why an export was refused, though the reply is a file', async () => {
    open('/profile', {
      ...withConsent(false),
      'get /users/profile': (c) => reply(c, 200, { data: { firstName: 'Asha' } }),
      'post /users/export': (c) => reply(c, 403, new Blob([JSON.stringify({ error: { message: 'Current password is incorrect' } })])),
    });
    fireEvent.change(await screen.findByLabelText('Password, to export or delete'), { target: { value: 'x' } });
    click('Export your data');
    expect(await screen.findByText('Current password is incorrect')).toBeTruthy();
  });

  it('shows who opened the records', async () => {
    const events = [
      { id: '1', action: 'share.file', via: 'share', at: '2026-12-19T10:00:00Z', userAgent: null, record: 'r1', title: 'Blood test' },
      { id: '2', action: 'record.view', via: 'owner', at: '2026-12-19T09:00:00Z', userAgent: null, record: 'gone', title: null },
    ];
    open('/access-history', { 'get /users/access-history': (c) => reply(c, 200, { data: events, pagination: { page: 1, pages: 1, total: 2 } }) });
    expect(await screen.findByText(/Someone with your share link opened a file of/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Blood test' }).getAttribute('href')).toBe('/reports/r1');
    expect(screen.getByText(/a record that was deleted/)).toBeTruthy();
  });
});

describe('sharing with a doctor', () => {
  const share = { id: 's1', label: 'Dr. Sen', records: 1, healthCard: false, hasPin: true, expiresAt: '2030-01-01T00:00:00Z', active: true };

  it('creates a link with a QR code, then turns it off', async () => {
    let shares = [];
    open('/share?record=r1', {
      'get /shares': (c) => reply(c, 200, { data: shares }),
      'post /shares': (c) => { shares = [share]; return reply(c, 201, { data: { ...share, token: 'T'.repeat(43) } }); },
      'delete /shares/s1': (c) => reply(c, 204, ''),
    });
    expect((await screen.findByLabelText(/Blood test/)).checked).toBe(true);
    type('The link works for', '1');
    type('PIN (optional)', '12');
    click('Create link');
    expect(await screen.findByText('Use a PIN of 4 to 8 digits')).toBeTruthy();
    type('PIN (optional)', '4821');
    click('Create link');
    expect((await screen.findByLabelText('Or send them the link')).value).toBe(`${window.location.origin}/shared#${'T'.repeat(43)}`);
    expect(await screen.findByAltText('QR code of the share link')).toBeTruthy();
    expect(sent('post /shares')[0].body).toEqual({ records: ['r1'], hours: 1, pin: '4821' });
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off Dr. Sen' }));
    await waitFor(() => expect(screen.queryByText('Links that still work')).toBeNull());
  });

  it('shows a doctor the records after the PIN, without an account', async () => {
    const data = {
      expiresAt: '2030-01-01T00:00:00Z', healthCard: null,
      records: [{ id: 'r1', person: 'Asha', title: 'Blood test', category: 'Lab', reportDate: '2026-03-05', description: '', doctor: null, files: [] }],
    };
    store.mockImplementation(async (url, body) => {
      if (body.pin === '4821') return { data: { data } };
      throw Object.assign(new Error('no'), { isAxiosError: true, response: { status: 401, data: { error: { message: body.pin ? 'That PIN is not right' : 'Enter the PIN' } } } });
    });
    window.history.pushState({}, '', '/');
    const token = 'T'.repeat(43);
    api.defaults.adapter = vi.fn(() => new Promise(() => {}));
    window.history.pushState({}, '', `/shared#${token}`);
    render(<BrowserRouter><AuthProvider><FamilyProvider><ToastProvider><App /></ToastProvider></FamilyProvider></AuthProvider></BrowserRouter>);
    await screen.findByRole('heading', { name: 'Enter the PIN' });
    type('PIN', '0000');
    click('Open');
    expect(await screen.findByText('That PIN is not right')).toBeTruthy();
    type('PIN', '4821');
    click('Open');
    expect(await screen.findByRole('heading', { name: 'Blood test' })).toBeTruthy();
    expect(store.mock.calls.every(([url]) => !url.includes(token))).toBe(true);
    expect(api.defaults.adapter).not.toHaveBeenCalled();
  });
});

it('a new user is shown how to start', async () => {
  open('/dashboard', { 'get /reports': (c) => reply(c, 200, page([])) });
  expect(await screen.findByRole('heading', { name: 'Get started' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Add family members' })).toBeTruthy();
});
