import { generate } from 'otplib';
import request from 'supertest';
import app from '../src/app.js';
import User from '../src/models/User.js';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { bearer, createUser, freshIp } from './helpers/users.js';

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

const post = (path, token, body) =>
  request(app).post(`/api/users/2fa/${path}`).set(bearer(token)).send(body);
const login = (user, password, code) =>
  request(app)
    .post('/api/users/login')
    .set('X-Forwarded-For', freshIp())
    .send({ email: user.email, password, code });
const profile = (token) => request(app).get('/api/users/profile').set(bearer(token));
// Codes are single use, so each test step takes one from the next 30-second window
// (the server accepts one window either side of now).
const codeAt = (secret, windows = 0) =>
  generate({ secret, epoch: Math.floor(Date.now() / 1000) + windows * 30 });
const wrongCode = async (secret) => {
  const near = await Promise.all([-2, -1, 0, 1, 2].map((w) => codeAt(secret, w)));
  return ['000000', '111111', '222222', '333333', '444444', '555555'].find((c) => !near.includes(c));
};

// A code from the previous window is refused once the current one ends, so don't start late.
const awaitFreshWindow = async () => {
  const msLeft = 30_000 - (Date.now() % 30_000);
  if (msLeft < 2000) await new Promise((resolve) => setTimeout(resolve, msLeft + 50));
};

const withTwoFactor = async () => {
  const account = await createUser();
  const { password, token } = account;
  const { secret } = (await post('setup', token, { currentPassword: password })).body.data;
  await awaitFreshWindow();
  const res = await post('enable', token, { code: await codeAt(secret, -1) });
  return { ...account, secret, recoveryCodes: res.body.data.recoveryCodes };
};

describe('turning on two-step login', () => {
  test('setup returns a secret and a link for the authenticator app', async () => {
    const { user, password, token } = await createUser();
    const res = await post('setup', token, { currentPassword: password });
    expect(res.status).toBe(200);
    expect(res.body.data.uri).toMatch(/^otpauth:\/\/totp\/MediTrack/);
    expect(res.body.data.uri).toContain(res.body.data.secret);
    // Not on until a code proves the app was set up, so nobody is locked out halfway.
    expect((await login(user, password)).body.data.token).toEqual(expect.any(String));
  });

  test('setup needs the current password', async () => {
    const { token } = await createUser();
    expect((await post('setup', token, { currentPassword: 'wrong-password' })).status).toBe(403);
  });

  test('a wrong code does not enable it', async () => {
    const { password, token } = await createUser();
    const { secret } = (await post('setup', token, { currentPassword: password })).body.data;
    expect((await post('enable', token, { code: await wrongCode(secret) })).status).toBe(400);
    expect((await profile(token)).body.data.twoFactorEnabled).toBe(false);
  });

  test('cannot be enabled before setup', async () => {
    const { token } = await createUser();
    expect((await post('enable', token, { code: '123456' })).status).toBe(400);
  });

  test('a right code enables it and gives 8 recovery codes', async () => {
    const { token, recoveryCodes } = await withTwoFactor();
    expect(new Set(recoveryCodes).size).toBe(8);
    expect((await profile(token)).body.data.twoFactorEnabled).toBe(true);
  });

  test('setup cannot replace the secret of an account that already has it on', async () => {
    const { token, password } = await withTwoFactor();
    expect((await post('setup', token, { currentPassword: password })).status).toBe(409);
  });

  test('neither the secret nor the recovery codes are stored or returned in plain text', async () => {
    const { user, token, secret, recoveryCodes } = await withTwoFactor();
    const stored = JSON.stringify(await User.findById(user._id).select('+twoFactor').lean());
    expect(stored).not.toContain(secret);
    recoveryCodes.forEach((code) => expect(stored).not.toContain(code));
    expect((await profile(token)).body.data).not.toHaveProperty('twoFactor');
  });
});

describe('logging in with two-step login on', () => {
  test('the password alone does not sign in', async () => {
    const { user, password } = await withTwoFactor();
    const res = await login(user, password);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { twoFactorRequired: true } });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('a wrong password does not reveal that it is on', async () => {
    const { user } = await withTwoFactor();
    const res = await login(user, 'wrong-password');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  test('password plus code signs in, but the same code only works once', async () => {
    const { user, password, secret } = await withTwoFactor();
    const code = await codeAt(secret);
    const res = await login(user, password, code);
    expect((await profile(res.body.data.token)).status).toBe(200);
    expect((await login(user, password, code)).status).toBe(401);
  });

  test('two simultaneous logins cannot share one code', async () => {
    const { user, password, secret } = await withTwoFactor();
    const code = await codeAt(secret);
    const results = await Promise.all([login(user, password, code), login(user, password, code)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  });

  test('a recovery code works once, in any case and without dashes', async () => {
    const { user, password, recoveryCodes } = await withTwoFactor();
    const typed = ` ${recoveryCodes[0].toUpperCase().replaceAll('-', ' ')} `;
    expect((await login(user, password, typed)).status).toBe(200);
    expect((await login(user, password, recoveryCodes[0])).status).toBe(401);
    expect((await login(user, password, recoveryCodes[1])).status).toBe(200);
  });

  test("another account's codes are useless", async () => {
    const a = await withTwoFactor();
    const b = await withTwoFactor();
    expect((await login(a.user, a.password, b.recoveryCodes[0])).status).toBe(401);
    expect((await login(a.user, a.password, await codeAt(b.secret))).status).toBe(401);
  });

  test('guessing codes with a stolen password locks the account', async () => {
    const { user, password, secret } = await withTwoFactor();
    const wrong = await wrongCode(secret);
    for (let i = 0; i < 5; i += 1) {
      // Repeating the password-only step must not reset the count.
      const res = await login(user, password, i % 2 ? undefined : wrong);
      expect(res.status).toBe(i % 2 ? 200 : 401);
    }
    expect((await login(user, password, wrong)).status).toBe(429);
  });
});

describe('turning it off', () => {
  test('needs both the password and a code', async () => {
    const { user, password, token, secret } = await withTwoFactor();
    const code = await codeAt(secret);
    expect((await post('disable', token, { currentPassword: 'wrong-password', code })).status).toBe(403);
    const wrong = await wrongCode(secret);
    expect((await post('disable', token, { currentPassword: password, code: wrong })).status).toBe(400);
    expect((await login(user, password)).body.data.twoFactorRequired).toBe(true);

    expect((await post('disable', token, { currentPassword: password, code })).status).toBe(204);
    expect((await login(user, password)).body.data.token).toEqual(expect.any(String));
    const stored = await User.findById(user._id).select('+twoFactor').lean();
    expect(stored.twoFactor).toBeUndefined();
  });

  test.each(['setup', 'enable', 'disable'])('%s needs a signed-in user', async (path) => {
    expect((await request(app).post(`/api/users/2fa/${path}`).send({})).status).toBe(401);
  });
});
