import { clearStorage, removeStorage, storedFiles } from './helpers/storageDir.js';
import mongoose from 'mongoose';
import request from 'supertest';
import yauzl from 'yauzl';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { sentEmails, waitForEmails } from './helpers/mailbox.js';
import { isV2 } from './helpers/reports.js';
import { bearer, createUser, freshIp } from './helpers/users.js';

const { default: app } = await import('../src/app.js');
const { default: AuditEvent } = await import('../src/models/AuditEvent.js');
const { default: Consent } = await import('../src/models/Consent.js');

beforeAll(connectTestDb);
beforeEach(() => { sentEmails().length = 0; });
afterEach(async () => {
  await clearTestDb();
  clearStorage();
});
afterAll(async () => {
  await closeTestDb();
  removeStorage();
});

const PDF = Buffer.from('%PDF-1.7\n%synthetic\n');
const setup = async (overrides) => {
  const { user, token, password } = await createUser({ emailVerified: true, ...overrides });
  const as = (method, path) => request(app)[method](`/api${path}`).set(bearer(token));
  const add = async (title, extra) =>
    (
      await as('post', '/reports')
        .field({ title, category: 'Lab', reportDate: '2024-03-01', ...extra })
        .attach('image', PDF, { filename: 'r.pdf', contentType: 'application/pdf' })
    ).body.data;
  return { user, token, password, as, add };
};

describe('consent', () => {
  const body = { firstName: 'Ada', email: 'ada@example.com', password: 'analytical-engine' };
  const signup = (b) => request(app).post('/api/users/signup').set('X-Forwarded-For', freshIp()).send(b);

  test('signing up needs the current privacy notice, and stores what was accepted and when', async () => {
    expect((await signup(body)).status).toBe(400);
    expect((await signup({ ...body, privacyVersion: '2020-01' })).status).toBe(400);
    const res = await signup({ ...body, privacyVersion: '2026-12' });
    expect(res.body.data.user.needsConsent).toBe(false);
    const [consent] = await Consent.find();
    expect(consent).toMatchObject({ purpose: 'privacy', granted: true, version: '2026-12' });
    expect(Date.now() - consent.at).toBeLessThan(5000);
  });

  test('people from before the notice are asked once', async () => {
    const { as } = await setup();
    expect((await as('get', '/users/profile')).body.data.needsConsent).toBe(true);
    await as('post', '/users/consents').send({ privacyVersion: '2026-12' });
    expect((await as('get', '/users/profile')).body.data.needsConsent).toBe(false);
    expect((await as('get', '/users/consents')).body.data).toHaveLength(1);
  });

  (isV2 ? test : test.skip)('a child’s profile needs a parent’s consent, recorded for that child', async () => {
    const { as } = await setup();
    const child = { name: 'Mini', relationship: 'child', dateOfBirth: '2020-01-01' };
    expect((await as('post', '/profiles').send(child)).status).toBe(400);
    const { _id } = (await as('post', '/profiles').send({ ...child, guardianConsent: true })).body.data;
    const consents = (await as('get', '/users/consents')).body.data;
    expect(consents).toEqual([expect.objectContaining({ purpose: 'child-profile', profile: _id })]);
    // Editing later doesn't ask again, but making an adult a child does.
    expect((await as('put', `/profiles/${_id}`).send({ allergies: ['Nuts'] })).status).toBe(200);
    const adult = (await as('post', '/profiles').send({ name: 'Ravi', relationship: 'sibling' })).body.data;
    expect((await as('put', `/profiles/${adult._id}`).send({ dateOfBirth: '2020-01-01' })).status).toBe(400);
  });
});

describe('access history', () => {
  test('lists views, downloads and changes with time and device, newest first', async () => {
    const { as, add } = await setup();
    const { _id } = await add('CBC');
    await as('get', `/reports/${_id}`).set('User-Agent', 'PhoneBrowser');
    await as('get', `/reports/${_id}/file`);
    await as('put', `/reports/${_id}`).send({ title: 'CBC 2' });
    const { data } = (await as('get', '/users/access-history')).body;
    expect(data.map((e) => e.action)).toEqual(['record.update', 'file.open', 'record.view', 'record.create']);
    expect(data[2]).toMatchObject({ title: 'CBC 2', userAgent: 'PhoneBrowser', via: 'owner' });
  });

  test('keeps no titles or plain IP addresses, and survives the record', async () => {
    const { as, add } = await setup();
    const { _id } = await add('HIV test');
    await as('delete', `/reports/${_id}`);
    const stored = JSON.stringify(await AuditEvent.find().lean());
    expect(stored).not.toMatch(/HIV|127\.0\.0\.1/);
    const { data } = (await as('get', '/users/access-history')).body;
    expect(data[0]).toMatchObject({ action: 'record.delete', record: _id, title: null });
  });

  test('cannot be rewritten', async () => {
    const { as, add } = await setup();
    await add('CBC');
    expect((await as('get', '/users/access-history')).body.data).toHaveLength(1);
    await expect(AuditEvent.updateMany({}, { action: 'login' })).rejects.toThrow(/cannot be changed/);
    const event = await AuditEvent.findOne();
    event.action = 'login';
    await expect(event.save()).rejects.toThrow(/cannot be changed/);
  });
});

// Reads a ZIP with a separate library, checking every file opens.
const unzip = (buffer) =>
  new Promise((resolve, reject) => {
    const files = {};
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      zip.on('entry', (entry) =>
        zip.openReadStream(entry, (openErr, stream) => {
          if (openErr) return reject(openErr);
          const chunks = [];
          stream.on('data', (c) => chunks.push(c));
          stream.on('end', () => {
            files[entry.fileName] = Buffer.concat(chunks);
            zip.readEntry();
          });
        })
      );
      zip.on('end', () => resolve(files));
      zip.readEntry();
    });
  });

describe('export', () => {
  test('gives every file plus an index', async () => {
    const { as, add, password } = await setup({ firstName: 'Asha' });
    await add('रक्त / test: "A"', { description: '=HYPERLINK("http://evil")' });
    await add('../../etc/passwd');
    const res = await as('post', '/users/export').send({ currentPassword: password }).responseType('blob');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');

    const files = await unzip(res.body);
    const pdfs = Object.keys(files).filter((n) => n.endsWith('.pdf'));
    expect(pdfs).toHaveLength(2);
    for (const name of pdfs) {
      expect(name).not.toContain('..');
      expect(Buffer.compare(files[name], PDF)).toBe(0);
    }
    const data = JSON.parse(files['data.json']);
    expect(data.records.map((r) => r.title).sort()).toEqual(['../../etc/passwd', 'रक्त / test: "A"']);
    expect(data.records.flatMap((r) => r.files).sort()).toEqual(pdfs.sort());
    expect(files['records.csv'].toString()).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(res.text ?? '').not.toContain('publicId');
  });

  test('needs the password and a confirmed email', async () => {
    const a = await setup();
    expect((await a.as('post', '/users/export').send({ currentPassword: 'wrong' })).status).toBe(403);
    const b = await setup({ emailVerified: false });
    expect((await b.as('post', '/users/export').send({ currentPassword: b.password })).status).toBe(403);
  });
});

describe('deleting the account', () => {
  const everythingLeft = async (userId) => {
    const collections = await mongoose.connection.db.listCollections().toArray();
    const found = await Promise.all(
      collections.map(async ({ name }) => {
        const c = mongoose.connection.db.collection(name);
        return (await c.countDocuments({ $or: [{ _id: userId }, { user: userId }] })) ? name : null;
      })
    );
    return found.filter(Boolean);
  };

  test('leaves nothing in the database or storage, and nobody else is affected', async () => {
    const me = await setup({ email: 'me@example.com' });
    const other = await setup();
    const report = await me.add('Mine');
    await other.add('Theirs');
    await me.as('post', '/doctors').send({ name: 'D', specialization: 'S', hospital: 'H' });
    await me.as('post', '/users/consents').send({ privacyVersion: '2026-12' });
    if (isV2) {
      await me.as('post', '/shares').send({ records: [report._id], hours: 1 });
      await me.as('post', '/uploads').send({ files: [{ mimeType: 'application/pdf', bytes: 10 }] });
    }
    const othersBefore = await everythingLeft(other.user._id);
    expect((await everythingLeft(me.user._id)).length).toBeGreaterThan(4);

    const res = await me.as('post', '/users/delete-account').send({ currentPassword: me.password });

    expect(res.status).toBe(204);
    expect(await everythingLeft(me.user._id)).toEqual([]);
    expect(await everythingLeft(other.user._id)).toEqual(othersBefore);
    expect(storedFiles()).toHaveLength(1);
    expect((await me.as('get', '/users/profile')).status).toBe(401);
    const [email] = await waitForEmails(1);
    expect(email.to).toEqual([{ email: 'me@example.com' }]);
    expect(email.subject).toMatch(/deleted/);
  });

  test('needs the right password', async () => {
    const me = await setup();
    expect((await me.as('post', '/users/delete-account').send({ currentPassword: 'wrong' })).status).toBe(403);
    expect(await everythingLeft(me.user._id)).toContain('users');
  });
});

(isV2 ? describe : describe.skip)('storage quota', () => {
  test('refuses files that would pass the limit, counting uploads still on their way', async () => {
    const { as } = await setup();
    const file = { mimeType: 'application/pdf', bytes: 10 * 1024 * 1024 };
    const ask = (n) => as('post', '/uploads').send({ files: Array.from({ length: n }, () => file) });
    for (let i = 0; i < 2; i += 1) expect((await ask(20)).status).toBe(201); // 400 MB
    expect((await ask(11)).status).toBe(413); // would be 510
    expect((await ask(10)).status).toBe(201); // exactly 500
    expect((await as('get', '/users/storage')).body.data).toEqual({ used: 500 * 1024 * 1024, limit: 500 * 1024 * 1024 });
  });
});
