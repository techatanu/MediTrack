// User B must never read, change or delete user A's data, on any route.
// A route added without an entry here fails the first test.
import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import request from 'supertest';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { bearer, createUser } from './helpers/users.js';

const storage = {
  uploadFile: jest.fn(),
  deleteFile: jest.fn(),
  getSignedUrl: jest.fn(() => ({ url: 'https://files.example/signed', expiresAt: new Date() })),
  logStorageError: jest.fn(),
};
jest.unstable_mockModule('../src/services/fileStorage.js', () => storage);
const { default: app } = await import('../src/app.js');
const { default: Doctor } = await import('../src/models/Doctor.js');
const { default: Report } = await import('../src/models/Report.js');
const routers = {
  '/api/users': (await import('../src/routes/users.js')).default,
  '/api/reports': (await import('../src/routes/reports.js')).default,
  '/api/doctors': (await import('../src/routes/doctors.js')).default,
};

beforeAll(connectTestDb);
beforeEach(() => jest.clearAllMocks());
afterEach(clearTestDb);
afterAll(closeTestDb);

const newReport = { title: 'CBC', category: 'Lab', reportDate: '2024-03-01' };
const newDoctor = { name: 'New', specialization: 'S', hospital: 'H' };

// Routes that take the id of something A owns. B gets the given status; A gets `owner`.
const BY_ID = [
  { route: 'GET /api/reports/:id', id: 'report', status: 404, owner: 200 },
  { route: 'GET /api/reports/:id/file', id: 'report', status: 404, owner: 200 },
  { route: 'PUT /api/reports/:id', id: 'report', body: { title: 'taken' }, status: 404, owner: 200 },
  { route: 'DELETE /api/reports/:id', id: 'report', status: 404, owner: 204 },
  { route: 'PUT /api/doctors/:id', id: 'doctor', body: { name: 'taken' }, status: 404, owner: 200 },
  { route: 'DELETE /api/doctors/:id', id: 'doctor', status: 404, owner: 204 },
  { route: 'DELETE /api/users/sessions/:id', id: 'session', status: 404, owner: 204 },
  // The id goes in the body here.
  { route: 'POST /api/reports', body: (a) => ({ ...newReport, doctor: a.doctor }), status: 400, owner: 201 },
];

// Routes that act on whoever is logged in. B also sends A's ids, which must be ignored.
const OWN_DATA = [
  { route: 'GET /api/reports', status: 200 },
  { route: 'GET /api/reports', query: (a) => `?doctor=${a.doctor}`, status: 200 },
  { route: 'POST /api/reports', body: newReport, status: 201 },
  { route: 'GET /api/doctors', status: 200 },
  { route: 'POST /api/doctors', body: newDoctor, status: 201 },
  { route: 'GET /api/users/profile', status: 200 },
  { route: 'PUT /api/users/profile', body: { firstName: 'Changed' }, status: 200 },
  {
    route: 'PUT /api/users/profile/password',
    body: { currentPassword: 'correct-horse-battery', newPassword: 'another-long-password' },
    status: 200,
  },
  { route: 'GET /api/users/sessions', status: 200 },
  { route: 'DELETE /api/users/sessions', status: 204 },
  { route: 'POST /api/users/verify-email/resend', status: 204 },
  { route: 'POST /api/users/2fa/setup', body: { currentPassword: 'correct-horse-battery' }, status: 200 },
  { route: 'POST /api/users/2fa/enable', body: { code: '000000' }, status: 400 },
  {
    route: 'POST /api/users/2fa/disable',
    body: { currentPassword: 'correct-horse-battery', code: '000000' },
    status: 400,
  },
];

// No logged-in user: these act on a password, cookie or emailed token, and are covered in
// auth, sessions and email tests.
const PUBLIC = [
  'POST /api/users/signup',
  'POST /api/users/login',
  'POST /api/users/refresh',
  'POST /api/users/logout',
  'POST /api/users/verify-email',
  'POST /api/users/forgot-password',
  'POST /api/users/reset-password',
];

const allRoutes = () =>
  Object.entries(routers).flatMap(([base, router]) =>
    router.stack
      .filter((layer) => layer.route)
      .flatMap(({ route }) =>
        Object.keys(route.methods).map(
          (method) => `${method.toUpperCase()} ${base}${route.path === '/' ? '' : route.path}`
        )
      )
  );

const setup = async () => {
  const a = await createUser({ firstName: 'Aparna', email: 'aparna@example.com' });
  const b = await createUser();
  const doctor = await Doctor.create({ ...newDoctor, name: 'Dr. Aparna', user: a.user._id });
  const report = await Report.create({
    ...newReport,
    title: 'Private to Aparna',
    doctor: doctor._id,
    user: a.user._id,
    file: {
      publicId: 'aparna-file',
      resourceType: 'image',
      deliveryType: 'authenticated',
      format: 'pdf',
      mimeType: 'application/pdf',
    },
  });
  const session = await mongoose.connection.collection('sessions').findOne({ user: a.user._id });
  const ids = {
    user: String(a.user._id),
    doctor: String(doctor._id),
    report: String(report._id),
    session: String(session._id),
  };
  return { a, b, ids };
};

// Everything stored about A, in every collection.
const everythingOf = async (userId) => {
  const _id = new mongoose.Types.ObjectId(userId);
  const collections = Object.values(mongoose.connection.collections);
  const found = await Promise.all(
    collections.map(async (c) => [c.name, await c.find({ $or: [{ _id }, { user: _id }] }).sort({ _id: 1 }).toArray()])
  );
  return Object.fromEntries(found);
};

const send = ({ route, id, body = {}, query }, token, ids) => {
  const [method, path] = route.split(' ');
  const url = path.replace(':id', ids[id]) + (query ? query(ids) : '');
  const payload = typeof body === 'function' ? body(ids) : body;
  const req = request(app)[method.toLowerCase()](url).set(bearer(token));
  return method === 'GET' ? req : req.send(payload);
};

test('every route is covered', () => {
  const covered = [...BY_ID, ...OWN_DATA].map((c) => c.route).concat(PUBLIC);
  expect([...new Set(covered)].sort()).toEqual([...new Set(allRoutes())].sort());
});

describe.each(BY_ID)('$route', (testCase) => {
  test('B is refused and nothing of A’s changes', async () => {
    const { b, ids } = await setup();
    const before = await everythingOf(ids.user);

    const res = await send(testCase, b.token, ids);

    expect(res.status).toBe(testCase.status);
    expect(res.text).not.toMatch(/aparna/i);
    expect(await everythingOf(ids.user)).toEqual(before);
    for (const call of [storage.deleteFile, storage.getSignedUrl]) expect(call).not.toHaveBeenCalled();
  });

  test('A is allowed', async () => {
    const { a, ids } = await setup();
    expect((await send(testCase, a.token, ids)).status).toBe(testCase.owner);
  });
});

test('B cannot move their own report to A’s doctor', async () => {
  const { b, ids } = await setup();
  const own = await Report.create({ ...newReport, user: b.user._id });
  const res = await request(app)
    .put(`/api/reports/${own._id}`)
    .set(bearer(b.token))
    .send({ doctor: ids.doctor });
  expect(res.status).toBe(400);
  expect((await Report.findById(own._id)).doctor).toBeUndefined();
});

describe.each(OWN_DATA)('$route', (testCase) => {
  test('only ever touches the caller’s own data', async () => {
    const { b, ids } = await setup();
    const before = await everythingOf(ids.user);
    const claims = { user: ids.user, userId: ids.user, id: ids.user, _id: ids.user };

    const res = await send({ ...testCase, body: { ...claims, ...testCase.body } }, b.token, ids);

    expect(res.status).toBe(testCase.status);
    expect(res.text).not.toMatch(/aparna/i);
    expect(await everythingOf(ids.user)).toEqual(before);
  });
});

test.each([...new Set([...BY_ID, ...OWN_DATA].map((c) => c.route))])('%s needs a login', async (route) => {
  const [method, path] = route.split(' ');
  const url = path.replace(':id', String(new mongoose.Types.ObjectId()));
  expect((await request(app)[method.toLowerCase()](url)).status).toBe(401);
});
