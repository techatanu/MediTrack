// What only exists with DATA_MODEL=v2.
import { createHash } from 'node:crypto';
import { jest } from '@jest/globals';
import request from 'supertest';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { bearer, createUser } from './helpers/users.js';

const stored = (publicId) => ({
  publicId, resourceType: 'image', deliveryType: 'authenticated', format: 'pdf', mimeType: 'application/pdf', bytes: 9,
});
const storage = {
  uploadFile: jest.fn(async () => stored('new-file')),
  deleteFile: jest.fn(),
  getSignedUrl: jest.fn(),
  logStorageError: jest.fn(),
};
jest.unstable_mockModule('../src/services/fileStorage.js', () => storage);
const { default: app } = await import('../src/app.js');
const { default: File } = await import('../src/models/File.js');
const { default: Profile } = await import('../src/models/Profile.js');
const { default: Record } = await import('../src/models/Record.js');
const { default: Report } = await import('../src/models/Report.js');
const { copyReportsToRecords } = await import('../src/migrations/reportsToRecords.js');
const { seedReport } = await import('./helpers/reports.js');

beforeAll(connectTestDb);
beforeEach(() => jest.clearAllMocks());
afterEach(clearTestDb);
afterAll(closeTestDb);

const PDF = Buffer.from('%PDF-1.7\n%synthetic test file\n');
const upload = (token) =>
  request(app)
    .post('/api/reports')
    .set(bearer(token))
    .field({ title: 'CBC', category: 'Lab', reportDate: '2024-03-01' })
    .attach('image', PDF, { filename: 'r.pdf', contentType: 'application/pdf' });

test('a new account’s first upload creates its own profile, a record and a file', async () => {
  const { user, token } = await createUser();
  const [first, second] = await Promise.all([upload(token), upload(token)]);
  expect([first.status, second.status]).toEqual([201, 201]);

  const profiles = await Profile.find({ user: user._id });
  expect(profiles).toHaveLength(1);
  const record = await Record.findById(first.body.data._id);
  expect(record.profile).toEqual(profiles[0]._id);
  const file = await File.findOne({ record: record._id });
  expect(file.user).toEqual(user._id);
  expect(file.sha256).toBe(createHash('sha256').update(PDF).digest('hex'));
  expect(await Report.countDocuments()).toBe(0);
});

test('deleting a record removes all its files and the old report, for good', async () => {
  const { user, token } = await createUser();
  const report = await seedReport({
    title: 'T', category: 'Lab', reportDate: new Date(), user: user._id, file: stored('page-1'),
  });
  await File.create({ user: user._id, record: report._id, position: 1, stored: stored('page-2') });

  const res = await request(app).delete(`/api/reports/${report._id}`).set(bearer(token));

  expect(res.status).toBe(204);
  expect(storage.deleteFile.mock.calls.map(([f]) => f.publicId)).toEqual(['page-1', 'page-2']);
  expect(await File.countDocuments()).toBe(0);
  expect(await Report.countDocuments()).toBe(0);
  // The next server start must not bring it back.
  await copyReportsToRecords({ apply: true });
  expect(await Record.countDocuments()).toBe(0);
});

test('no record is left behind if its file cannot be saved', async () => {
  const { token } = await createUser();
  jest.spyOn(File, 'insertMany').mockRejectedValueOnce(new Error('database down'));
  jest.spyOn(console, 'error').mockImplementation(() => {});
  expect((await upload(token)).status).toBe(500);
  expect(await Record.countDocuments()).toBe(0);
  expect(storage.deleteFile).toHaveBeenCalledWith(expect.objectContaining({ publicId: 'new-file' }));
  jest.restoreAllMocks();
});
