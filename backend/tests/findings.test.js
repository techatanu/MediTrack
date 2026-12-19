import { clearStorage, removeStorage } from './helpers/storageDir.js';
import request from 'supertest';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { makePdf } from './helpers/pdf.js';
import { bearer, createUser } from './helpers/users.js';

const { default: app } = await import('../src/app.js');
const { readFile } = await import('../src/jobs/readFile.js');

beforeAll(connectTestDb);
afterEach(async () => {
  await clearTestDb();
  clearStorage();
});
afterAll(async () => {
  await closeTestDb();
  removeStorage();
});

const setup = async () => {
  const { token } = await createUser();
  const as = (method, url) => request(app)[method](`/api${url}`).set(bearer(token));
  const [self] = (await as('get', '/profiles')).body.data;
  const add = async (text, fields) => {
    const { data } = (
      await as('post', '/reports')
        .field({ title: 'Report', category: 'Lab', reportDate: '2024-03-01', ...fields })
        .attach('image', makePdf(text), { filename: 'r.pdf', contentType: 'application/pdf' })
    ).body;
    await readFile(data.files[0].id);
    return data._id;
  };
  const summary = async () => (await as('get', `/summary?profile=${self._id}`)).body.data;
  return { as, add, self, summary };
};
const tsh = { test: 'TSH', value: 6.8, unit: 'mIU/L', low: 0.4, high: 4.2 };

test('suggests what it read, but uses nothing until the user confirms it', async () => {
  const { as, add, summary } = await setup();
  const id = await add('TSH 6.8 mIU/L 0.4 - 4.2');

  expect((await as('get', `/reports/${id}`)).body.data.needsReview).toBe(true);
  const before = (await as('get', `/reports/${id}/findings`)).body.data;
  expect(before).toMatchObject({ status: 'needs-review', labs: [], medicines: [] });
  expect(before.found.labs).toEqual([{ ...tsh, page: 1, sure: true }]);
  expect((await summary()).tests).toEqual([]);

  // The user corrects the value.
  const saved = await as('put', `/reports/${id}/findings`).send({ labs: [{ ...tsh, value: 8.6, page: 1 }], medicines: [] });
  expect(saved.body.data).toMatchObject({ status: 'reviewed', found: null });
  expect((await as('get', `/reports/${id}`)).body.data.needsReview).toBe(false);
  expect((await summary()).tests[0].results[0]).toMatchObject({ value: 8.6, abnormal: true });
});

test('reading the file again never overwrites what the user confirmed', async () => {
  const { as, add } = await setup();
  const id = await add('TSH 6.8 mIU/L 0.4 - 4.2');
  await as('put', `/reports/${id}/findings`).send({ labs: [], medicines: [] });
  const { files } = (await as('get', `/reports/${id}`)).body.data;
  await readFile(files[0].id);
  expect((await as('get', `/reports/${id}/findings`)).body.data).toMatchObject({ status: 'reviewed', labs: [], found: null });
});

test('nothing to review when nothing was recognised', async () => {
  const { as, add } = await setup();
  const id = await add('Hello');
  expect((await as('get', `/reports/${id}`)).body.data.needsReview).toBe(false);
});

test('puts results in date order, keeps units apart, and follows the record', async () => {
  const { as, add, summary, self } = await setup();
  const confirm = async (reportDate, lab, medicines = []) => {
    const id = await add('x', { reportDate });
    expect((await as('put', `/reports/${id}/findings`).send({ labs: [lab], medicines })).status).toBe(200);
    return id;
  };
  const newest = await confirm('2024-06-01', { ...tsh, value: 3 }, [{ name: 'Thyroxine', strength: '50 mcg', frequency: 'OD' }]);
  await confirm('2023-06-01', { ...tsh, value: 9 });
  await confirm('2024-01-01', { test: 'TSH', value: 2, unit: 'other' });

  const { tests, medicines } = await summary();
  expect(tests.map((t) => [t.unit, t.results.map((r) => r.value)])).toEqual([['mIU/L', [9, 3]], ['other', [2]]]);
  expect(tests[0].results.map((r) => r.abnormal)).toEqual([true, false]);
  expect(medicines).toEqual([expect.objectContaining({ name: 'Thyroxine', strength: '50 mcg', record: newest })]);

  const mum = (await as('post', '/profiles').send({ name: 'Meena', relationship: 'parent' })).body.data;
  await as('put', `/reports/${newest}`).send({ profile: mum._id });
  expect((await summary()).medicines).toEqual([]);
  expect((await as('get', `/summary?profile=${mum._id}`)).body.data.medicines).toHaveLength(1);
  await as('delete', `/reports/${newest}`);
  expect((await as('get', `/summary?profile=${mum._id}`)).body.data.medicines).toEqual([]);
  expect(self._id).toBeDefined();
});

test.each([
  ['a result that is not a number', { labs: [{ ...tsh, value: 'high' }], medicines: [] }],
  ['a range upside down', { labs: [{ ...tsh, low: 9 }], medicines: [] }],
  ['a medicine without a name', { labs: [], medicines: [{ name: ' ' }] }],
])('refuses %s', async (_, body) => {
  const { as, add } = await setup();
  const id = await add('x');
  expect((await as('put', `/reports/${id}/findings`).send(body)).status).toBe(400);
});
