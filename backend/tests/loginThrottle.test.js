import request from 'supertest';
import app from '../src/app.js';
import LoginAttempts from '../src/models/LoginAttempts.js';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { createUser, freshIp } from './helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

// A new IP every time: the per-IP limit can't be what stops these.
const login = (email, password = 'wrong-password') =>
  request(app)
    .post('/api/users/login')
    .set('X-Forwarded-For', freshIp())
    .send({ email, password });
const fail = async (email, times) => {
  for (let i = 0; i < times; i += 1) expect((await login(email)).status).toBe(401);
};
const lockSeconds = async () => {
  const { lockedUntil } = await LoginAttempts.findOne().lean();
  return Math.round((lockedUntil - Date.now()) / 1000);
};
const endLock = () => LoginAttempts.updateMany({}, { lockedUntil: new Date(Date.now() - 1) });

describe('login limit per account', () => {
  test('after 5 failures from different IPs even the right password must wait', async () => {
    const { user, password } = await createUser();
    await fail(user.email, 5);

    const res = await login(user.email, password);
    expect(res.status).toBe(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(60);
    expect(res.body.error.message).toMatch(/try again in 1 minute\b/i);
  });

  test('the right password works once the wait is over, and clears the count', async () => {
    const { user, password } = await createUser();
    await fail(user.email, 5);
    await endLock();
    expect((await login(user.email, password)).status).toBe(200);
    await fail(user.email, 4);
    expect((await login(user.email, password)).status).toBe(200);
  });

  test('the wait doubles with each further failure, up to 15 minutes', async () => {
    const { user } = await createUser();
    await fail(user.email, 5);
    const waits = [await lockSeconds()];
    for (let i = 0; i < 5; i += 1) {
      await endLock();
      await fail(user.email, 1);
      waits.push(await lockSeconds());
    }
    expect(waits).toEqual([60, 120, 240, 480, 900, 900]);
  });

  test('sending guesses in parallel does not get extra tries', async () => {
    const { user } = await createUser();
    const results = await Promise.all(Array.from({ length: 20 }, () => login(user.email)));
    expect(results.filter((r) => r.status === 401)).toHaveLength(5);
    expect(results.filter((r) => r.status === 429)).toHaveLength(15);
  });

  test('changing the case of the email does not reset the count', async () => {
    const { user } = await createUser({ email: 'grace@example.com' });
    await fail('GRACE@example.com', 3);
    await fail(user.email, 2);
    expect((await login('Grace@Example.com')).status).toBe(429);
  });

  test('an email with no account is limited identically, so it reveals nothing', async () => {
    await fail('nobody@example.com', 5);
    const unknown = await login('nobody@example.com');
    await clearTestDb();
    const { user } = await createUser();
    await fail(user.email, 5);
    const known = await login(user.email);
    expect(unknown.status).toBe(429);
    expect(unknown.body).toEqual(known.body);
  });

  test('other accounts are not affected', async () => {
    const victim = await createUser();
    const other = await createUser();
    await fail(victim.user.email, 5);
    expect((await login(other.user.email, other.password)).status).toBe(200);
  });

  test('stores no plain email and expires by itself', async () => {
    await fail('grace@example.com', 1);
    const doc = await LoginAttempts.findOne().lean();
    expect(JSON.stringify(doc)).not.toContain('grace');
    expect(doc.expiresAt.getTime()).toBeGreaterThan(Date.now());
    const indexes = await LoginAttempts.collection.indexes();
    expect(indexes.some((i) => i.expireAfterSeconds === 0)).toBe(true);
  });
});
