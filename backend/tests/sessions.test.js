import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import Session from '../src/models/Session.js';
import User from '../src/models/User.js';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { bearer, createUser, freshIp } from './helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

const ORIGIN = 'https://medi-track-lemon.vercel.app';
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile';

const refreshCookie = (res) =>
  (res.headers['set-cookie'] || []).find((c) => c.startsWith('refreshToken='));
// "refreshToken=value" — what a browser sends back.
const cookiePair = (res) => refreshCookie(res).split(';')[0];

const login = (user, password, userAgent = CHROME_ANDROID) =>
  request(app)
    .post('/api/users/login')
    .set('X-Forwarded-For', freshIp())
    .set('User-Agent', userAgent)
    .send({ email: user.email, password });
const post = (path, cookie, origin = ORIGIN) => {
  const req = request(app).post(path).set('Origin', origin);
  return cookie ? req.set('Cookie', cookie) : req;
};
const refresh = (cookie, origin) => post('/api/users/refresh', cookie, origin);
const profile = (token) => request(app).get('/api/users/profile').set(bearer(token));

// A user logged in through the real endpoint.
const loggedIn = async () => {
  const { user, password } = await createUser();
  await Session.deleteMany({});
  const res = await login(user, password);
  return { user, password, token: res.body.data.token, cookie: cookiePair(res), res };
};
const endGracePeriod = () => Session.updateMany({}, { rotatedAt: new Date(Date.now() - 60_000) });

describe('login and signup', () => {
  test('set an httpOnly, Secure, SameSite=Strict cookie limited to the auth routes', async () => {
    const { res } = await loggedIn();
    const cookie = refreshCookie(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/users(;|$)/);
  });

  test('signup starts a session too', async () => {
    const res = await request(app)
      .post('/api/users/signup')
      .set('X-Forwarded-For', freshIp())
      .send({ firstName: 'Ada', email: 'ada@example.com', password: 'analytical-engine', privacyVersion: '2026-12' });
    expect((await refresh(cookiePair(res))).status).toBe(200);
  });

  test('the access token lasts 15 minutes', async () => {
    const { token } = await loggedIn();
    const { iat, exp } = jwt.decode(token);
    expect(exp - iat).toBe(15 * 60);
  });

  test('never put the refresh token in the body or store it in plain text', async () => {
    const { res, cookie } = await loggedIn();
    const [family, secret] = decodeURIComponent(cookie.split('=')[1]).split('.');
    expect(secret.length).toBeGreaterThanOrEqual(43); // 32 random bytes
    expect(res.text).not.toContain(secret);
    expect(res.text).not.toContain(family);
    expect(JSON.stringify(await Session.find().lean())).not.toContain(secret);
  });

  test('reject a cross-site form post, so nobody can be logged in to an attacker account', async () => {
    const { user, password } = await createUser();
    const res = await login(user, password).set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
    expect(refreshCookie(res)).toBeUndefined();
  });
});

describe('POST /api/users/refresh', () => {
  test('returns a working access token and the user, and rotates the cookie', async () => {
    const { user, cookie } = await loggedIn();
    const res = await refresh(cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(user.email);
    expect((await profile(res.body.data.token)).status).toBe(200);
    expect(cookiePair(res)).not.toBe(cookie);
    expect((await refresh(cookiePair(res))).status).toBe(200);
  });

  test('reusing an old refresh token ends the whole session', async () => {
    const { cookie } = await loggedIn();
    const rotated = await refresh(cookie);
    await endGracePeriod();

    expect((await refresh(cookie)).status).toBe(401);
    // The newest token and its access token are dead too: we can't tell thief from owner.
    expect((await refresh(cookiePair(rotated))).status).toBe(401);
    expect((await profile(rotated.body.data.token)).status).toBe(401);
  });

  test('two tabs refreshing together both stay signed in', async () => {
    const { cookie } = await loggedIn();
    const results = await Promise.all([refresh(cookie), refresh(cookie), refresh(cookie)]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    // Only one tab rotates; the browser's shared cookie stays valid.
    const rotated = results.filter(refreshCookie);
    expect(rotated).toHaveLength(1);
    expect((await refresh(cookiePair(rotated[0]))).status).toBe(200);
  });

  test('a token two rotations old is reuse even straight away', async () => {
    const { cookie } = await loggedIn();
    const second = await refresh(cookie);
    await refresh(cookiePair(second));
    expect((await refresh(cookie)).status).toBe(401);
    expect(await Session.countDocuments()).toBe(0);
  });

  test.each([
    ['no cookie', undefined],
    ['a malformed cookie', 'refreshToken=nonsense'],
    ['an unknown session', `refreshToken=${'a'.repeat(22)}.${'b'.repeat(43)}`],
    ['a JSON cookie', 'refreshToken=j%3A%7B%22%24ne%22%3A1%7D'],
  ])('rejects %s', async (_, cookie) => {
    await loggedIn();
    expect((await refresh(cookie)).status).toBe(401);
    expect(await Session.countDocuments()).toBe(1);
  });

  test('rejects an expired session and clears the cookie', async () => {
    const { cookie } = await loggedIn();
    await Session.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    const res = await refresh(cookie);
    expect(res.status).toBe(401);
    expect(refreshCookie(res)).toMatch(/^refreshToken=;/);
  });

  test('refreshing does not extend the session past its original end', async () => {
    const { cookie } = await loggedIn();
    const before = await Session.findOne().lean();
    await refresh(cookie);
    const after = await Session.findOne().lean();
    expect(after.expiresAt).toEqual(before.expiresAt);
  });

  test('rejects another site (CSRF)', async () => {
    const { cookie } = await loggedIn();
    expect((await refresh(cookie, 'https://evil.example')).status).toBe(403);
    expect((await refresh(cookie, 'null')).status).toBe(403);
  });

  test('rejects the session of a deleted user', async () => {
    const { user, cookie } = await loggedIn();
    await User.deleteOne({ _id: user._id });
    expect((await refresh(cookie)).status).toBe(401);
  });
});

describe('POST /api/users/logout', () => {
  test('ends the session on the server and clears the cookie', async () => {
    const { token, cookie } = await loggedIn();
    const res = await post('/api/users/logout', cookie);
    expect(res.status).toBe(204);
    expect(refreshCookie(res)).toMatch(/^refreshToken=;/);
    expect((await refresh(cookie)).status).toBe(401);
    expect((await profile(token)).status).toBe(401);
  });

  test('succeeds without a session', async () => {
    expect((await post('/api/users/logout')).status).toBe(204);
  });

  test('rejects another site (CSRF)', async () => {
    const { token, cookie } = await loggedIn();
    expect((await post('/api/users/logout', cookie, 'https://evil.example')).status).toBe(403);
    expect((await profile(token)).status).toBe(200);
  });
});

describe('managing sessions', () => {
  const list = (token) => request(app).get('/api/users/sessions').set(bearer(token));
  const end = (token, id = '') => request(app).delete(`/api/users/sessions/${id}`).set(bearer(token));

  test('lists my devices, marks the current one and leaks no token data', async () => {
    const { user, password, token } = await loggedIn();
    await login(user, password, 'Firefox on a laptop');
    await createUser(); // someone else's session

    const res = await list(token);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data.filter((s) => s.current)).toEqual([
      expect.objectContaining({ userAgent: CHROME_ANDROID }),
    ]);
    expect(Object.keys(res.body.data[0]).sort()).toEqual(
      ['createdAt', 'current', 'id', 'lastUsedAt', 'userAgent']
    );
  });

  test('ending another device signs it out at once', async () => {
    const { user, password, token } = await loggedIn();
    const other = await login(user, password, 'Firefox');
    const target = (await list(token)).body.data.find((s) => !s.current);

    expect((await end(token, target.id)).status).toBe(204);
    expect((await profile(other.body.data.token)).status).toBe(401);
    expect((await refresh(cookiePair(other))).status).toBe(401);
    expect((await profile(token)).status).toBe(200);
  });

  test("cannot see or end another user's session", async () => {
    const { token } = await loggedIn();
    const victim = await createUser();
    const [session] = (await list(victim.token)).body.data;
    expect((await end(token, session.id)).status).toBe(404);
    expect((await profile(victim.token)).status).toBe(200);
  });

  test('logging out everywhere ends all of my sessions and nobody else’s', async () => {
    const { user, password, token } = await loggedIn();
    const other = await login(user, password);
    const bystander = await createUser();

    const res = await end(token);
    expect(res.status).toBe(204);
    expect(refreshCookie(res)).toMatch(/^refreshToken=;/);
    expect((await profile(token)).status).toBe(401);
    expect((await profile(other.body.data.token)).status).toBe(401);
    expect((await refresh(cookiePair(other))).status).toBe(401);
    expect((await profile(bystander.token)).status).toBe(200);
  });

  test('changing the password keeps this device and signs out the others', async () => {
    const { user, password, token, cookie } = await loggedIn();
    const other = await login(user, password);

    const res = await request(app)
      .put('/api/users/profile/password')
      .set(bearer(token))
      .send({ currentPassword: password, newPassword: 'brand-new-password' });
    expect(res.status).toBe(200);
    expect((await profile(res.body.data.token)).status).toBe(200);
    expect((await refresh(cookie)).status).toBe(200);
    expect((await refresh(cookiePair(other))).status).toBe(401);
  });
});
