import request from 'supertest';
import app from '../src/app.js';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { bearer, createUser } from './helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('rate limiting', () => {
  // A different email each time, so the per-account limit isn't what blocks these.
  const failLogin = (xForwardedFor, i) =>
    request(app)
      .post('/api/users/login')
      .set('X-Forwarded-For', xForwardedFor)
      .send({ email: `guess${i}@example.com`, password: 'wrong-password' });

  test('blocks an IP after 50 failed logins across accounts', async () => {
    for (let i = 0; i < 50; i += 1) expect((await failLogin('203.0.113.1', i)).status).toBe(401);
    const blocked = await failLogin('203.0.113.1', 50);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toMatch(/too many attempts/i);
    // Another IP is unaffected.
    expect((await failLogin('203.0.113.4', 51)).status).toBe(401);
  });

  test('successful logins do not count toward the limit', async () => {
    const { user, password } = await createUser();
    for (let i = 0; i < 52; i += 1) {
      const res = await request(app)
        .post('/api/users/login')
        .set('X-Forwarded-For', '203.0.113.2')
        .send({ email: user.email, password });
      expect(res.status).toBe(200);
    }
  });

  test('cannot be escaped by forging X-Forwarded-For', async () => {
    // The proxy appends the real address after whatever the client sent.
    const attempt = (i) => failLogin(`192.0.2.${i}, 203.0.113.8`, i);
    for (let i = 0; i < 50; i += 1) await attempt(i);
    expect((await attempt(50)).status).toBe(429);
  });

  test('blocks an IP after 30 signups in an hour', async () => {
    const signup = (i) =>
      request(app)
        .post('/api/users/signup')
        .set('X-Forwarded-For', '203.0.113.5')
        .send({ firstName: 'S', email: `s${i}@example.com`, password: 'password-123', privacyVersion: '2026-12' });

    for (let i = 0; i < 30; i += 1) expect((await signup(i)).status).toBe(201);
    expect((await signup(30)).status).toBe(429);
  });

  test('throttles current-password guessing per user', async () => {
    const { token } = await createUser();
    const guess = () =>
      request(app)
        .put('/api/users/profile/password')
        .set(bearer(token))
        .send({ currentPassword: 'guess-password', newPassword: 'brand-new-password' });

    for (let i = 0; i < 10; i += 1) expect((await guess()).status).toBe(403);
    expect((await guess()).status).toBe(429);
  });
});
