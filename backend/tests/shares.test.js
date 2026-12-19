import { clearStorage, removeStorage } from './helpers/storageDir.js';
import { jest } from '@jest/globals';
import request from 'supertest';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { bearer, createUser, freshIp } from './helpers/users.js';

const { default: app } = await import('../src/app.js');
const { default: Share } = await import('../src/models/Share.js');

beforeAll(connectTestDb);
afterEach(async () => {
  jest.restoreAllMocks();
  await clearTestDb();
  clearStorage();
});
afterAll(async () => {
  await closeTestDb();
  removeStorage();
});

const PDF = Buffer.from('%PDF-1.7\n%synthetic\n');
const setup = async () => {
  const { user, token } = await createUser({ firstName: 'Asha', email: 'asha@example.com', emailVerified: true });
  const as = (method, path) => request(app)[method](`/api${path}`).set(bearer(token));
  const add = async (title) =>
    (
      await as('post', '/reports')
        .field({ title, category: 'Lab', reportDate: '2024-03-01', description: `Notes on ${title}` })
        .attach('image', PDF, { filename: 'r.pdf', contentType: 'application/pdf' })
    ).body.data;
  const [shown, hidden] = [await add('Shown'), await add('Hidden')];
  const share = async (body) => {
    const res = await as('post', '/shares').send({ records: [shown._id], hours: 24, ...body });
    expect(res.status).toBe(201);
    return res.body.data;
  };
  return { user, as, shown, hidden, share };
};
const visit = (body) => request(app).post('/api/shared').set('X-Forwarded-For', freshIp()).send(body);
const visitFile = (body) => request(app).post('/api/shared/file').set('X-Forwarded-For', freshIp()).send(body);

test('a doctor sees only the chosen records, without an account or the owner’s details', async () => {
  const { share, shown } = await setup();
  const { token } = await share({ label: 'Dr. Sen' });
  const res = await visit({ token });

  expect(res.status).toBe(200);
  expect(res.body.data.records).toEqual([
    expect.objectContaining({ id: shown._id, title: 'Shown', person: 'Asha', description: 'Notes on Shown' }),
  ]);
  expect(res.headers['cache-control']).toBe('no-store');
  for (const secret of ['Hidden', 'asha@example.com', 'Dr. Sen', 'publicId']) expect(res.text).not.toContain(secret);
});

test('files come through our own server, only for shared records', async () => {
  const { share, shown, hidden } = await setup();
  const { token } = await share();
  const ok = await visitFile({ token, record: shown._id, file: shown.files[0].id }).buffer(true);
  expect(ok.status).toBe(200);
  expect(ok.headers['content-type']).toBe('application/pdf');
  expect(Buffer.compare(ok.body, PDF)).toBe(0);
  expect((await visitFile({ token, record: hidden._id, file: hidden.files[0].id })).status).toBe(404);
  expect((await visitFile({ token, record: shown._id, file: hidden.files[0].id })).status).toBe(404);
});

test('turning a link off works at once, for the page and its files', async () => {
  const { as, share, shown } = await setup();
  const { token, id } = await share();
  expect((await as('delete', `/shares/${id}`)).status).toBe(204);
  expect((await visit({ token })).status).toBe(404);
  expect((await visitFile({ token, record: shown._id, file: shown.files[0].id })).status).toBe(404);
  expect((await as('get', '/shares')).body.data[0].active).toBe(false);
});

test('a link stops working when it expires', async () => {
  const { share } = await setup();
  const { token, id, expiresAt } = await share({ hours: 1 });
  expect(Math.round((new Date(expiresAt) - Date.now()) / 60000)).toBe(60);
  await Share.updateOne({ _id: id }, { expiresAt: new Date(Date.now() - 1000) });
  expect((await visit({ token })).status).toBe(404);
});

test('a deleted record disappears from the link', async () => {
  const { as, share, shown } = await setup();
  const { token } = await share();
  await as('delete', `/reports/${shown._id}`);
  expect((await visit({ token })).body.data.records).toEqual([]);
});

describe('PIN', () => {
  test('is asked for, and is not stored or returned', async () => {
    const { share } = await setup();
    const created = await share({ pin: '4821' });
    expect(created.hasPin).toBe(true);
    expect(JSON.stringify(created)).not.toContain('4821');
    expect(JSON.stringify(await Share.findOne().lean())).not.toContain('4821');
    expect((await visit({ token: created.token })).status).toBe(401);
    expect((await visit({ token: created.token, pin: '1111' })).status).toBe(401);
    expect((await visit({ token: created.token, pin: '4821' })).status).toBe(200);
  });

  test('five wrong PINs end the link, even sent all at once and from many places', async () => {
    const { share } = await setup();
    const { token } = await share({ pin: '4821' });
    const guesses = await Promise.all(Array.from({ length: 12 }, (_, i) => visit({ token, pin: `000${i % 10}` })));
    expect(guesses.filter((r) => r.status === 401)).toHaveLength(5);
    expect((await visit({ token, pin: '4821' })).status).toBe(404);
  });
});

test('the token itself is never stored or listed', async () => {
  const { as, share } = await setup();
  const { token } = await share();
  expect(JSON.stringify(await Share.find().lean())).not.toContain(token);
  expect((await as('get', '/shares')).text).not.toContain(token);
});

test('sharing is locked until the email is confirmed', async () => {
  const { user, as, shown } = await setup();
  user.emailVerified = false;
  await user.save();
  const res = await as('post', '/shares').send({ records: [shown._id], hours: 1 });
  expect(res.status).toBe(403);
});

test('shares a health card', async () => {
  const { as, share } = await setup();
  const [self] = (await as('get', '/profiles')).body.data;
  await as('put', `/profiles/${self._id}`).send({ allergies: ['Penicillin'], bloodGroup: 'O+' });
  const { token } = await share({ records: [], healthCard: self._id });
  const { records, healthCard } = (await visit({ token })).body.data;
  expect(records).toEqual([]);
  expect(healthCard).toMatchObject({ name: 'Asha', allergies: ['Penicillin'], bloodGroup: 'O+' });
});

test.each([
  ['nothing chosen', { records: [] }],
  ['a lifetime that isn’t offered', { hours: 1000 }],
  ['a PIN that is too short', { pin: '12' }],
])('refuses %s', async (_, body) => {
  const { as, shown } = await setup();
  expect((await as('post', '/shares').send({ records: [shown._id], hours: 1, ...body })).status).toBe(400);
});

test('every visit shows in the owner’s access history', async () => {
  const { as, share, shown } = await setup();
  const { token } = await share();
  await visit({ token }).set('User-Agent', 'ClinicBrowser/1.0');
  await visitFile({ token, record: shown._id, file: shown.files[0].id });
  const { data } = (await as('get', '/users/access-history')).body;
  expect(data.slice(0, 3).map((e) => [e.action, e.via, e.title])).toEqual([
    ['share.file', 'share', 'Shown'],
    ['share.open', 'share', null],
    ['share.create', 'owner', null],
  ]);
  expect(data[1].userAgent).toBe('ClinicBrowser/1.0');
});
