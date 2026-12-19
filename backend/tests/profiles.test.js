import { jest } from '@jest/globals';
import request from 'supertest';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { bearer, createUser } from './helpers/users.js';

const storage = { deleteFile: jest.fn(), getSignedUrl: jest.fn(), logStorageError: jest.fn() };
jest.unstable_mockModule('../src/services/fileStorage.js', () => ({
  uploadFile: jest.fn(), createUploadTarget: jest.fn(), openFile: jest.fn(), ...storage,
}));
const { default: app } = await import('../src/app.js');
const { default: File } = await import('../src/models/File.js');
const { default: Record } = await import('../src/models/Record.js');
const { default: User } = await import('../src/models/User.js');

beforeAll(connectTestDb);
beforeEach(() => jest.clearAllMocks());
afterEach(clearTestDb);
afterAll(closeTestDb);

const client = async (overrides) => {
  const { user, token } = await createUser(overrides);
  const call = (method) => (path) => request(app)[method](`/api${path}`).set(bearer(token));
  return { user, get: call('get'), post: call('post'), put: call('put'), del: call('delete') };
};
const mother = { name: 'Mother', relationship: 'parent', bloodGroup: 'B+' };
const report = { title: 'CBC', category: 'Lab', reportDate: '2024-03-01' };

test('starts with your own profile, named after the account', async () => {
  const me = await client({ firstName: 'Asha', lastName: 'Rao', bloodGroup: 'O+' });
  const { body } = await me.get('/profiles');
  expect(body.data).toHaveLength(1);
  expect(body.data[0]).toMatchObject({ name: 'Asha Rao', relationship: 'self', bloodGroup: 'O+' });
});

test('adds family members, yourself first', async () => {
  const me = await client();
  const created = await me.post('/profiles').send(mother);
  expect(created.status).toBe(201);
  expect(created.body.data).toMatchObject(mother);
  const { body } = await me.get('/profiles');
  expect(body.data.map((p) => p.relationship)).toEqual(['self', 'parent']);
});

test('allows 6 profiles, even when requests arrive together', async () => {
  const me = await client();
  const results = await Promise.all(Array.from({ length: 8 }, () => me.post('/profiles').send(mother)));
  expect(results.filter((r) => r.status === 201)).toHaveLength(5);
  expect((await me.get('/profiles')).body.data).toHaveLength(6);
});

test.each([
  ['no name', { relationship: 'parent' }],
  ['an unknown relationship', { name: 'X', relationship: 'boss' }],
  ['a second self', { name: 'X', relationship: 'self' }],
])('rejects %s', async (_, body) => {
  const me = await client();
  expect((await me.post('/profiles').send(body)).status).toBe(400);
});

test('keeps a health card', async () => {
  const me = await client();
  const { _id } = (await me.post('/profiles').send(mother)).body.data;
  const card = {
    allergies: ['Penicillin'], conditions: ['Diabetes'], medicines: ['Metformin 500 mg'],
    emergencyContact: { name: 'Ravi', phone: '+91 98765 43210' },
  };
  expect((await me.put(`/profiles/${_id}`).send(card)).body.data).toMatchObject({ ...mother, ...card });
  const cleared = (await me.put(`/profiles/${_id}`).send({ allergies: [], bloodGroup: null })).body.data;
  expect(cleared.allergies).toEqual([]);
  expect(cleared.bloodGroup ?? null).toBeNull();
  expect(cleared.conditions).toEqual(['Diabetes']);
});

test('your own blood group is kept in one place, on the account', async () => {
  const me = await client();
  const [self] = (await me.get('/profiles')).body.data;
  await me.put(`/profiles/${self._id}`).send({ bloodGroup: 'AB-', allergies: ['Dust'] });
  expect((await User.findById(me.user._id)).bloodGroup).toBe('AB-');
  expect((await me.get('/users/profile')).body.data.bloodGroup).toBe('AB-');
  expect((await me.get('/profiles')).body.data[0]).toMatchObject({ bloodGroup: 'AB-', allergies: ['Dust'] });
  expect((await me.put(`/profiles/${self._id}`).send({ relationship: 'child' })).status).toBe(400);
});

describe('records belong to one profile', () => {
  const setup = async () => {
    const me = await client();
    const [self] = (await me.get('/profiles')).body.data;
    const mum = (await me.post('/profiles').send(mother)).body.data;
    await me.post('/reports').send({ ...report, title: 'Mine' });
    const hers = (await me.post('/reports').send({ ...report, title: 'Hers', profile: mum._id })).body.data;
    return { me, self, mum, hers };
  };

  test('lists one profile or all of them', async () => {
    const { me, self, mum } = await setup();
    const titles = async (qs) => (await me.get(`/reports${qs}`)).body.data.map((r) => r.title).sort();
    expect(await titles('')).toEqual(['Hers', 'Mine']);
    expect(await titles(`?profile=${mum._id}`)).toEqual(['Hers']);
    expect(await titles(`?profile=${self._id}`)).toEqual(['Mine']);
  });

  test('a record can be moved to another of your profiles', async () => {
    const { me, self, hers } = await setup();
    expect((await me.put(`/reports/${hers._id}`).send({ profile: self._id })).body.data.profile).toBe(self._id);
  });

  test('deleting a profile deletes its records and their files', async () => {
    const { me, mum, hers } = await setup();
    const stored = { publicId: 'p1', resourceType: 'image', deliveryType: 'authenticated', format: 'pdf' };
    await File.create({ user: me.user._id, record: hers._id, stored });
    expect((await me.del(`/profiles/${mum._id}`)).status).toBe(204);
    expect(storage.deleteFile).toHaveBeenCalledWith(expect.objectContaining({ publicId: 'p1' }));
    expect(await File.countDocuments()).toBe(0);
    expect((await Record.find()).map((r) => r.title)).toEqual(['Mine']);
    expect((await me.get('/profiles')).body.data).toHaveLength(1);
  });

  test('a profile is kept if a file could not be deleted, so it can be retried', async () => {
    const { me, mum, hers } = await setup();
    const stored = { publicId: 'p1', resourceType: 'image', deliveryType: 'authenticated' };
    await File.create({ user: me.user._id, record: hers._id, stored });
    storage.deleteFile.mockRejectedValueOnce(new Error('storage down'));
    expect((await me.del(`/profiles/${mum._id}`)).status).toBe(502);
    expect((await me.get('/profiles')).body.data).toHaveLength(2);
    expect((await me.del(`/profiles/${mum._id}`)).status).toBe(204);
  });

  test('your own profile cannot be deleted', async () => {
    const { me, self } = await setup();
    expect((await me.del(`/profiles/${self._id}`)).status).toBe(400);
    expect(await Record.countDocuments()).toBe(2);
  });
});

describe('finding records', () => {
  const setup = async () => {
    const me = await client();
    const add = (fields) => me.post('/reports').send({ ...report, ...fields });
    await add({ title: 'Chest X-ray', category: 'Imaging', reportDate: '2024-01-10', tags: ['Lungs', 'lungs ', 'Yearly'] });
    await add({ title: 'Sugar test', description: 'Fasting, for DIABETES', reportDate: '2024-02-10', followUpDate: '2030-01-01' });
    await add({ title: 'Flu shot', category: 'Vaccination', reportDate: '2024-03-10', tags: ['yearly'] });
    const titles = async (qs) => {
      const res = await me.get(`/reports${qs}`);
      expect(res.status).toBe(200);
      return res.body.data.map((r) => r.title);
    };
    return { me, titles };
  };

  test('searches titles, notes and tags', async () => {
    const { titles } = await setup();
    expect(await titles('?search=x-ray')).toEqual(['Chest X-ray']);
    expect(await titles('?search=diabetes')).toEqual(['Sugar test']);
    expect(await titles('?search=lung')).toEqual(['Chest X-ray']);
  });

  test('filters by type, tag and an inclusive date range', async () => {
    const { titles } = await setup();
    expect(await titles('?category=Imaging')).toEqual(['Chest X-ray']);
    expect(await titles('?tag=Yearly&sort=reportDate')).toEqual(['Chest X-ray', 'Flu shot']);
    expect(await titles('?from=2024-01-10&to=2024-02-10&sort=reportDate')).toEqual(['Chest X-ray', 'Sugar test']);
  });

  test('tidies tags and rejects too many', async () => {
    const { me } = await setup();
    const { body } = await me.get('/reports?search=chest');
    expect(body.data[0].tags).toEqual(['lungs', 'yearly']);
    const many = Array.from({ length: 11 }, (_, i) => `t${i}`);
    expect((await me.post('/reports').send({ ...report, tags: many })).status).toBe(400);
  });

  test('edits tags, notes and the follow-up date', async () => {
    const { me } = await setup();
    const { _id } = (await me.get('/reports?search=sugar')).body.data[0];
    const { body } = await me.put(`/reports/${_id}`).send({ tags: ['Sugar'], description: '', followUpDate: null });
    expect(body.data.tags).toEqual(['sugar']);
    expect(body.data.description).toBe('');
    expect(body.data.followUpDate ?? null).toBeNull();
  });
});
