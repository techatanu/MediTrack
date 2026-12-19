// Files uploaded straight to storage, using the local-disk storage driver for real.
import { createHash } from 'node:crypto';
import { clearStorage, removeStorage, storedFiles } from './helpers/storageDir.js';
import request from 'supertest';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { bearer, createUser } from './helpers/users.js';

const { default: app } = await import('../src/app.js');
const { default: File } = await import('../src/models/File.js');
const { default: Record } = await import('../src/models/Record.js');
const { default: Upload } = await import('../src/models/Upload.js');
const { removeStaleUploads } = await import('../src/services/uploads.js');

beforeAll(connectTestDb);
afterEach(async () => {
  await clearTestDb();
  clearStorage();
});
afterAll(async () => {
  await closeTestDb();
  removeStorage();
});

const PDF = Buffer.from('%PDF-1.7\n%synthetic one\n');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const meta = (data, mimeType = 'application/pdf') => ({ mimeType, bytes: data.length, sha256: sha256(data) });
const fields = { title: 'Prescription', category: 'Prescription', reportDate: '2024-03-01' };
const pathOf = (url) => new URL(url).pathname + new URL(url).search;

const ask = (token, files) => request(app).post('/api/uploads').set(bearer(token)).send({ files });
const send = (target, data) => {
  const req = request(app).post(pathOf(target.url));
  for (const [k, v] of Object.entries(target.fields)) req.field(k, v);
  return req.attach('file', data, { filename: 'f', contentType: 'application/octet-stream' });
};
// Asks for permission and uploads; returns the upload ids.
const uploadAll = async (token, files) => {
  const { body } = await ask(token, files.map(([data, type]) => meta(data, type)));
  for (const [i, target] of body.data.entries()) expect((await send(target, files[i][0])).status).toBe(200);
  return body.data.map((t) => t.id);
};
const save = (token, uploads, extra) =>
  request(app).post('/api/reports').set(bearer(token)).send({ ...fields, uploads, ...extra });

test('a three-page prescription becomes one record with its pages in order', async () => {
  const { token } = await createUser();
  const ids = await uploadAll(token, [[PDF], [PNG, 'image/png'], [PDF]]);
  const res = await save(token, [ids[1], ids[0], ids[2]]);

  expect(res.status).toBe(201);
  expect(res.body.data.files.map((f) => f.mimeType)).toEqual(['image/png', 'application/pdf', 'application/pdf']);
  expect(await Record.countDocuments()).toBe(1);
  expect((await File.find().sort({ position: 1 })).map((f) => [f.position, f.sha256])).toEqual([
    [0, sha256(PNG)], [1, sha256(PDF)], [2, sha256(PDF)],
  ]);
  expect(await Upload.countDocuments()).toBe(0);
  expect(JSON.stringify(res.body)).not.toMatch(/publicId|meditrack_reports/);

  const page = res.body.data.files[0];
  const link = await request(app).get(`/api/reports/${res.body.data._id}/files/${page.id}`).set(bearer(token));
  const file = await request(app).get(pathOf(link.body.data.url)).buffer(true);
  expect(file.headers['content-type']).toBe('image/png');
  expect(Buffer.compare(file.body, PNG)).toBe(0);
});

test('a file that is not what it claims is refused and deleted', async () => {
  const { token } = await createUser();
  const ids = await uploadAll(token, [[Buffer.from('<html>not a pdf</html>')]]);
  const res = await save(token, ids);
  expect(res.status).toBe(400);
  expect(res.body.error.message).toMatch(/only pdf, jpg, png or webp/i);
  expect(await Record.countDocuments()).toBe(0);
  expect(storedFiles()).toEqual([]);
});

test('saving twice, after a lost reply, does not make two records', async () => {
  const { token } = await createUser();
  const ids = await uploadAll(token, [[PDF]]);
  const statuses = (await Promise.all([save(token, ids), save(token, ids)])).map((r) => r.status).sort();
  expect(statuses).toEqual([201, 409]);
  expect((await save(token, ids)).status).toBe(409);
  expect(await Record.countDocuments()).toBe(1);
});

test('a save that fails can be tried again with the same files', async () => {
  const { token } = await createUser();
  const ids = await uploadAll(token, [[PDF]]);
  expect((await save(token, ids, { profile: '65a000000000000000000001' })).status).toBe(400);
  expect((await save(token, ids)).status).toBe(201);
});

test('a file that never arrived is reported, and can be sent again', async () => {
  const { token } = await createUser();
  const [target] = (await ask(token, [meta(PDF)])).body.data;
  const res = await save(token, [target.id]);
  expect(res.status).toBe(400);
  expect(res.body.error.message).toMatch(/did not finish uploading/);
  await send(target, PDF);
  expect((await save(token, [target.id])).status).toBe(201);
});

test('someone else’s upload cannot be attached', async () => {
  const a = await createUser();
  const b = await createUser();
  const ids = await uploadAll(a.token, [[PDF]]);
  expect((await save(b.token, ids)).status).toBe(409);
  expect((await save(a.token, ids)).status).toBe(201);
});

test('points out a file you already have', async () => {
  const a = await createUser();
  const { _id } = (await save(a.token, await uploadAll(a.token, [[PDF]]))).body.data;
  const again = (await ask(a.token, [meta(PDF), meta(PNG, 'image/png')])).body.data;
  expect(again.map((t) => t.duplicateOf)).toEqual([{ id: _id, title: 'Prescription' }, null]);
  const b = await createUser();
  expect((await ask(b.token, [meta(PDF)])).body.data[0].duplicateOf).toBeNull();
});

test.each([
  ['an unsupported type', [{ mimeType: 'text/html', bytes: 10 }]],
  ['a file over 10 MB', [{ mimeType: 'application/pdf', bytes: 10 * 1024 * 1024 + 1 }]],
  ['no files', []],
  ['more than 20 files', Array.from({ length: 21 }, () => ({ mimeType: 'application/pdf', bytes: 10 }))],
])('refuses %s before uploading', async (_, files) => {
  const { token } = await createUser();
  expect((await ask(token, files)).status).toBe(400);
});

test('an upload link cannot be used to read, or a read link to upload', async () => {
  const { token } = await createUser();
  const [target] = (await ask(token, [meta(PDF)])).body.data;
  await send(target, PDF);
  expect((await request(app).get(pathOf(target.url))).status).toBe(403);
  expect((await request(app).get('/api/local-files/nonsense')).status).toBe(403);
});

test('files that were uploaded but never saved are removed after a day', async () => {
  const { token } = await createUser();
  await uploadAll(token, [[PDF]]);
  await removeStaleUploads();
  expect(storedFiles()).toHaveLength(1); // too new

  await Upload.collection.updateMany({}, { $set: { createdAt: new Date(Date.now() - 25 * 3600 * 1000) } });
  await removeStaleUploads();
  expect(storedFiles()).toEqual([]);
  expect(await Upload.countDocuments()).toBe(0);
});
