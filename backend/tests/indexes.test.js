import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import Doctor from '../src/models/Doctor.js';
import File from '../src/models/File.js';
import Record from '../src/models/Record.js';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { isV2, seedReports } from './helpers/reports.js';
import { bearer, createUser } from './helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

// Runs a request with MongoDB's profiler on and returns how it executed the find on a collection.
// This checks the query the route really sends, not a copy of it.
const profileFind = async (collection, send) => {
  const { db } = mongoose.connection;
  await db.command({ profile: 2 });
  try {
    expect((await send()).status).toBe(200);
  } finally {
    await db.command({ profile: 0 });
  }
  const entry = await db
    .collection('system.profile')
    .findOne({ ns: `${db.databaseName}.${collection}`, 'command.find': collection });
  await db.collection('system.profile').drop();
  return entry;
};

const seed = async () => {
  const me = await createUser();
  const other = await createUser();
  const doctor = await Doctor.create({ name: 'A', specialization: 'S', hospital: 'H', user: me.user._id });
  await Doctor.create({ name: 'B', specialization: 'S', hospital: 'H', user: other.user._id });
  const reports = (user, count, extra) =>
    Array.from({ length: count }, (_, i) => ({
      title: `R${i}`,
      category: i % 2 ? 'Lab' : 'Prescription',
      reportDate: new Date(2024, 0, i + 1),
      user,
      ...extra,
    }));
  await seedReports([
    ...reports(me.user._id, 20, { doctor: doctor._id }),
    ...reports(other.user._id, 60),
  ]);
  return { ...me, doctor };
};

describe('list queries use an index', () => {
  test.each([
    ['newest added (default)', '', 10],
    ['newest report date', '&sort=-reportDate', 10],
    ['oldest report date', '&sort=reportDate', 10],
    ['one category', '&category=Lab', 10],
    ['one category by report date', '&category=Lab&sort=-reportDate', 20],
  ])('reports: %s', async (_, query, maxDocsRead) => {
    const { token } = await seed();
    const plan = await profileFind(isV2 ? 'records' : 'reports', () =>
      request(app).get(`/api/reports?limit=10${query}`).set(bearer(token))
    );
    expect(plan.planSummary).toMatch(/^IXSCAN/);
    expect(plan.hasSortStage).toBeUndefined(); // already in order, nothing sorted in memory
    expect(plan.docsExamined).toBeLessThanOrEqual(maxDocsRead);
  });

  test('reports for one doctor', async () => {
    const { token, doctor } = await seed();
    const plan = await profileFind(isV2 ? 'records' : 'reports', () =>
      request(app).get(`/api/reports?doctor=${doctor._id}`).set(bearer(token))
    );
    expect(plan.planSummary).toMatch(/^IXSCAN/);
    expect(plan.docsExamined).toBeLessThanOrEqual(20);
  });

  (isV2 ? test : test.skip).each(['', '&sort=-reportDate'])('one family member%s', async (sort) => {
    const { token } = await seed();
    const { profile } = await Record.findOne();
    const plan = await profileFind('records', () =>
      request(app).get(`/api/reports?limit=10&profile=${profile}${sort}`).set(bearer(token))
    );
    expect(plan.planSummary).toMatch(/^IXSCAN/);
    expect(plan.hasSortStage).toBeUndefined();
  });

  (isV2 ? test : test.skip)('the files of the listed records', async () => {
    const { token } = await seed();
    await File.insertMany(
      (await Record.find()).map((r) => ({ user: r.user, record: r._id, legacyUrl: 'https://example.com/a.pdf' }))
    );
    const plan = await profileFind('files', () =>
      request(app).get('/api/reports?limit=10').set(bearer(token))
    );
    expect(plan.planSummary).toMatch(/^IXSCAN/);
    expect(plan.hasSortStage).toBeUndefined();
    expect(plan.docsExamined).toBe(10);
  });

  test('doctors', async () => {
    const { token } = await seed();
    const plan = await profileFind('doctors', () => request(app).get('/api/doctors').set(bearer(token)));
    expect(plan.planSummary).toMatch(/^IXSCAN/);
    expect(plan.docsExamined).toBe(1);
  });
});
