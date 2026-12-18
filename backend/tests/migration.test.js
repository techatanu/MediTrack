import mongoose from 'mongoose';
import request from 'supertest';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { bearer, createUser } from './helpers/users.js';
import app from '../src/app.js';
import Doctor from '../src/models/Doctor.js';
import File from '../src/models/File.js';
import Profile from '../src/models/Profile.js';
import Record from '../src/models/Record.js';
import Report from '../src/models/Report.js';
import { copyReportsToRecords } from '../src/migrations/reportsToRecords.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

const storedFile = {
  publicId: 'meditrack_reports/abc',
  resourceType: 'image',
  deliveryType: 'authenticated',
  format: 'pdf',
  mimeType: 'application/pdf',
  bytes: 1234,
};
const legacyUrl = 'https://res.cloudinary.com/demo/image/upload/v1700000000/meditrack_reports/old.pdf';
const raw = (name) => mongoose.connection.collection(name);
const rawReports = () => raw('reports').find().sort({ _id: 1 }).toArray();
const apply = () => copyReportsToRecords({ apply: true });

// One of each kind of report found in the old data, across two users.
const seed = async () => {
  const a = (await createUser()).user;
  const b = (await createUser()).user;
  const idle = (await createUser()).user; // has no reports
  const doctor = await Doctor.create({ name: 'D', specialization: 'S', hospital: 'H', user: a._id });
  const base = { category: 'Lab', reportDate: new Date('2024-01-15') };
  const [priv, legacy, bare, dangling, others] = await Report.create([
    {
      ...base, title: 'Private', description: 'Fasting', user: a._id, doctor: doctor._id,
      file: storedFile, createdAt: new Date('2024-01-16T10:00:00Z'),
    },
    { ...base, title: 'Legacy', user: a._id, fileUrl: legacyUrl, createdAt: new Date('2023-05-01') },
    { ...base, title: 'No file', category: 'Prescription', user: a._id },
    { ...base, title: 'Dangling', user: a._id, doctor: new mongoose.Types.ObjectId() },
    { ...base, title: 'Other user', user: b._id },
  ]);
  return { a, b, idle, doctor, priv, legacy, bare, dangling, others };
};

describe('copying reports to records', () => {
  test('a dry run counts everything and writes nothing', async () => {
    await seed();
    const result = await copyReportsToRecords();
    expect(result).toMatchObject({ reports: 5, toCopy: 5, copied: 0, files: 2, problems: [] });
    expect(await Record.countDocuments()).toBe(0);
    expect(await File.countDocuments()).toBe(0);
    expect(await Profile.countDocuments()).toBe(0);
  });

  test('copies every field, keeping ids and dates', async () => {
    const { a, doctor, priv } = await seed();
    expect(await apply()).toMatchObject({ reports: 5, copied: 5, files: 2, problems: [] });

    const self = await Profile.findOne({ user: a._id });
    expect(await raw('records').findOne({ _id: priv._id })).toMatchObject({
      title: 'Private',
      description: 'Fasting',
      category: 'Lab',
      reportDate: new Date('2024-01-15'),
      createdAt: new Date('2024-01-16T10:00:00Z'),
      doctor: doctor._id,
      user: a._id,
      profile: self._id,
    });
    const file = await raw('files').findOne({ record: priv._id });
    expect(file).toMatchObject({ user: a._id, position: 0, status: 'ready', stored: storedFile });
    // Never measured for old files, so not made up.
    expect(file.sha256).toBeUndefined();
    expect(file.pageCount).toBeUndefined();
  });

  test('keeps files that were uploaded before storage was private', async () => {
    const { legacy } = await seed();
    await apply();
    const file = await File.findOne({ record: legacy._id });
    expect(file.legacyUrl).toBe(legacyUrl);
    expect(file.stored).toBeUndefined();
  });

  test('a report without a file gets no File', async () => {
    const { bare } = await seed();
    await apply();
    expect(await File.countDocuments({ record: bare._id })).toBe(0);
  });

  test('drops links to doctors that no longer exist, and says so', async () => {
    const { dangling } = await seed();
    const { droppedDoctors } = await apply();
    expect(droppedDoctors).toEqual([String(dangling._id)]);
    expect((await Record.findById(dangling._id)).doctor).toBeUndefined();
  });

  test('every user gets one "self" profile, and their records belong to it', async () => {
    const { a, b, idle, others } = await seed();
    await apply();
    for (const user of [a, b, idle]) {
      expect(await Profile.countDocuments({ user: user._id, relationship: 'self' })).toBe(1);
    }
    const profileOfB = await Profile.findOne({ user: b._id });
    expect((await Record.findById(others._id)).profile).toEqual(profileOfB._id);
  });

  test('never changes the old reports', async () => {
    await seed();
    const before = await rawReports();
    await apply();
    expect(await rawReports()).toEqual(before);
  });

  test('running it again changes nothing, even after a record was edited', async () => {
    const { priv } = await seed();
    await apply();
    await Record.updateOne({ _id: priv._id }, { title: 'Edited later' });

    expect(await apply()).toMatchObject({ reports: 5, toCopy: 0, copied: 0, problems: [] });
    expect((await Record.findById(priv._id)).title).toBe('Edited later');
    expect(await Record.countDocuments()).toBe(5);
    expect(await File.countDocuments()).toBe(2);
    expect(await Profile.countDocuments()).toBe(3);
  });

  test('finishes a run that was interrupted between a file and its record', async () => {
    const { priv } = await seed();
    await apply();
    await Record.deleteOne({ _id: priv._id });

    expect(await apply()).toMatchObject({ toCopy: 1, copied: 1, problems: [] });
    expect(await File.countDocuments({ record: priv._id })).toBe(1);
  });

  test('copies old documents the current rules would reject, as they are', async () => {
    const { a } = await seed();
    const { insertedId } = await raw('reports').insertOne({ user: a._id, title: '', category: 'Scan' });
    expect((await apply()).problems).toEqual([]);
    expect(await raw('records').findOne({ _id: insertedId })).toMatchObject({ title: '', category: 'Scan' });
  });

  test('reports a field it does not know instead of losing it silently', async () => {
    const { priv } = await seed();
    await raw('reports').updateOne({ _id: priv._id }, { $set: { hospitalWard: 'secret ward' } });
    for (const run of [copyReportsToRecords, apply]) {
      const { problems } = await run();
      expect(problems).toEqual([`report ${priv._id}: unknown field "hospitalWard"`]);
    }
    // Checked before writing, because the server then stays on v1 and copies would go stale.
    expect(await Record.countDocuments()).toBe(0);
    expect(await Profile.countDocuments()).toBe(0);
  });

  test('lists reports whose owner no longer exists and leaves them alone', async () => {
    const { others, b } = await seed();
    await raw('users').deleteOne({ _id: b._id });
    expect(await apply()).toMatchObject({ copied: 4, orphans: [String(others._id)], problems: [] });
    expect(await Record.exists({ _id: others._id })).toBeNull();
  });

  test('two servers starting at once do not collide', async () => {
    await seed();
    const results = await Promise.all([apply(), apply()]);
    for (const { problems } of results) expect(problems).toEqual([]);
    expect(await Record.countDocuments()).toBe(5);
    expect(await File.countDocuments()).toBe(2);
    expect(await Profile.countDocuments()).toBe(3);
  });
});

// If v2 copied the reports but didn't stay up, v1 goes on serving them.
describe('changes made in v1 after copying reach v2 at the next start', () => {
  const setup = async () => {
    const { user, token } = await createUser();
    const doctor = await Doctor.create({ name: 'D', specialization: 'S', hospital: 'H', user: user._id });
    const report = await Report.create({
      title: 'Old', category: 'Lab', reportDate: new Date(), user: user._id, doctor: doctor._id,
      fileUrl: 'https://example.com/not-cloudinary.pdf',
    });
    await apply();
    const call = (method, path) => request(app)[method](path).set(bearer(token));
    return { report, doctor, call };
  };

  test('a deleted report does not come back', async () => {
    const { report, call } = await setup();
    expect((await call('delete', `/api/reports/${report._id}`)).status).toBe(204);
    await apply();
    expect(await Record.countDocuments()).toBe(0);
    expect(await File.countDocuments()).toBe(0);
  });

  test('an edit is kept', async () => {
    const { report, call } = await setup();
    await call('put', `/api/reports/${report._id}`).send({ title: 'New' });
    await apply();
    expect((await Record.findById(report._id)).title).toBe('New');
    expect(await File.countDocuments({ record: report._id })).toBe(1);
  });

  test('a deleted doctor stays unlinked', async () => {
    const { report, doctor, call } = await setup();
    await call('delete', `/api/doctors/${doctor._id}`);
    await apply();
    expect((await Record.findById(report._id)).doctor).toBeUndefined();
  });

  test('another user cannot discard the copy', async () => {
    const { report } = await setup();
    const intruder = await createUser();
    await request(app).delete(`/api/reports/${report._id}`).set(bearer(intruder.token));
    expect(await Record.countDocuments()).toBe(1);
    expect(await File.countDocuments()).toBe(1);
  });
});
