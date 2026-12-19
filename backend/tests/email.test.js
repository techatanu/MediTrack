import { jest } from '@jest/globals';
import request from 'supertest';
import { logger } from '../src/utils/logger.js';
import app from '../src/app.js';
import EmailToken from '../src/models/EmailToken.js';
import User from '../src/models/User.js';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { sentEmails, settle, tokenIn, waitForEmails } from './helpers/mailbox.js';
import { bearer, createUser, freshIp } from './helpers/users.js';

beforeAll(connectTestDb);
beforeEach(() => {
  sentEmails().length = 0;
});
afterEach(async () => {
  jest.restoreAllMocks();
  await clearTestDb();
});
afterAll(closeTestDb);

const NEW_PASSWORD = 'a-brand-new-password';
const post = (path, body, token) => {
  const req = request(app).post(`/api/users/${path}`).set('X-Forwarded-For', freshIp());
  return (token ? req.set(bearer(token)) : req).send(body);
};
const profile = (token) => request(app).get('/api/users/profile').set(bearer(token));
const expireTokens = () => EmailToken.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });

const signUp = async (email = 'ada@example.com') => {
  const res = await post('signup', { firstName: 'Ada', email, password: 'analytical-engine', privacyVersion: '2026-12' });
  const [message] = await waitForEmails(1);
  return { res, token: res.body.data.token, message };
};
const askForReset = async (email, expected = 1) => {
  await post('forgot-password', { email });
  return (await waitForEmails(expected)).at(-1);
};

describe('verifying an email address', () => {
  test('signing up sends a link that verifies the account once', async () => {
    const { token, message } = await signUp();
    expect(message.to).toEqual([{ email: 'ada@example.com' }]);
    expect(message.textContent).toContain('https://medi-track-lemon.vercel.app/verify-email#token=');
    expect((await profile(token)).body.data.emailVerified).toBe(false);

    const body = { token: tokenIn(message) };
    expect((await post('verify-email', body)).status).toBe(204);
    expect((await profile(token)).body.data.emailVerified).toBe(true);
    expect((await post('verify-email', body)).status).toBe(400);
  });

  test('the link lasts 24 hours and is stored only as a hash', async () => {
    const { message } = await signUp();
    const stored = await EmailToken.findOne().lean();
    expect(JSON.stringify(stored)).not.toContain(tokenIn(message));
    const hours = (stored.expiresAt - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);
    await expireTokens();
    expect((await post('verify-email', { token: tokenIn(message) })).status).toBe(400);
  });

  test('signup still works when the email provider is down, and logs no address', async () => {
    const log = jest.spyOn(logger, 'error').mockImplementation(() => {});
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('down: ada@example.com'));
    const res = await post('signup', { firstName: 'Ada', email: 'ada@example.com', password: 'analytical-engine', privacyVersion: '2026-12' });
    expect(res.status).toBe(201);
    await settle();
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain('ada@');
  });

  test('can be sent again, up to 3 times an hour', async () => {
    const { token } = await signUp();
    for (let i = 0; i < 3; i += 1) expect((await post('verify-email/resend', {}, token)).status).toBe(204);
    expect((await post('verify-email/resend', {}, token)).status).toBe(429);
    expect(await waitForEmails(4)).toHaveLength(4);
  });

  test('resend reports a provider failure and sends nothing once verified', async () => {
    const { token, message } = await signUp();
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 500 }));
    jest.spyOn(logger, 'error').mockImplementation(() => {});
    expect((await post('verify-email/resend', {}, token)).status).toBe(503);

    await post('verify-email', { token: tokenIn(message) });
    fetch.mockClear();
    expect((await post('verify-email/resend', {}, token)).status).toBe(204);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('changing the email needs a new verification, and the old link is dead', async () => {
    const { token, message } = await signUp();
    const res = await request(app)
      .put('/api/users/profile')
      .set(bearer(token))
      .send({ email: 'countess@example.com', currentPassword: 'analytical-engine' });
    expect(res.body.data.emailVerified).toBe(false);
    expect((await post('verify-email', { token: tokenIn(message) })).status).toBe(400);

    const second = (await waitForEmails(2))[1];
    expect(second.to).toEqual([{ email: 'countess@example.com' }]);
    expect((await post('verify-email', { token: tokenIn(second) })).status).toBe(204);
  });
});

describe('forgot password', () => {
  test('replies the same whether or not the account exists', async () => {
    const { user } = await createUser();
    const known = await post('forgot-password', { email: user.email });
    const unknown = await post('forgot-password', { email: 'nobody@example.com' });
    expect(known.status).toBe(202);
    expect([unknown.status, unknown.body]).toEqual([known.status, known.body]);
    await settle();
    expect(sentEmails().map((e) => e.to[0].email)).toEqual([user.email]);
  });

  test('the link sets a new password, works once and ends every session', async () => {
    const { user, password, token } = await createUser();
    const message = await askForReset(user.email);
    expect(message.textContent).toContain('/reset-password#token=');
    const body = { token: tokenIn(message), newPassword: NEW_PASSWORD };

    expect((await post('reset-password', body)).status).toBe(204);
    expect((await profile(token)).status).toBe(401);
    expect((await post('login', { email: user.email, password })).status).toBe(401);
    expect((await post('login', { email: user.email, password: NEW_PASSWORD })).status).toBe(200);
    expect((await post('reset-password', body)).status).toBe(400);
  });

  test('the owner is told that the password was changed', async () => {
    const { user } = await createUser();
    const message = await askForReset(user.email);
    await post('reset-password', { token: tokenIn(message), newPassword: NEW_PASSWORD });
    const notice = (await waitForEmails(2))[1];
    expect(notice.subject).toMatch(/password was changed/i);
    expect(notice.textContent).not.toContain('#token=');
  });

  test('two simultaneous uses of one link: only one succeeds', async () => {
    const { user } = await createUser();
    const token = tokenIn(await askForReset(user.email));
    const results = await Promise.all(
      ['first-new-password', 'second-new-password'].map((newPassword) =>
        post('reset-password', { token, newPassword })
      )
    );
    expect(results.map((r) => r.status).sort()).toEqual([204, 400]);
  });

  test('the link expires after 30 minutes', async () => {
    const { user } = await createUser();
    const message = await askForReset(user.email);
    const { expiresAt } = await EmailToken.findOne().lean();
    expect((expiresAt - Date.now()) / 60_000).toBeLessThanOrEqual(30);
    await expireTokens();
    const res = await post('reset-password', { token: tokenIn(message), newPassword: NEW_PASSWORD });
    expect(res.status).toBe(400);
  });

  test('a weak password is refused without using up the link', async () => {
    const { user } = await createUser();
    const token = tokenIn(await askForReset(user.email));
    expect((await post('reset-password', { token, newPassword: 'short' })).status).toBe(400);
    expect((await post('reset-password', { token, newPassword: NEW_PASSWORD })).status).toBe(204);
  });

  test('a reset cancels the other links that were sent', async () => {
    const { user } = await createUser();
    const first = tokenIn(await askForReset(user.email));
    const second = tokenIn(await askForReset(user.email, 2));
    await post('reset-password', { token: second, newPassword: NEW_PASSWORD });
    expect((await post('reset-password', { token: first, newPassword: 'another-password' })).status).toBe(400);
  });

  test('a verification link cannot reset a password', async () => {
    const { message } = await signUp();
    const res = await post('reset-password', { token: tokenIn(message), newPassword: NEW_PASSWORD });
    expect(res.status).toBe(400);
  });

  test('one inbox gets at most 3 reset emails in 30 minutes', async () => {
    const { user } = await createUser();
    for (let i = 0; i < 5; i += 1) {
      expect((await post('forgot-password', { email: user.email })).status).toBe(202);
      await settle();
    }
    expect(sentEmails()).toHaveLength(3);
  });

  test('gets a locked-out user back in, and keeps two-step login on', async () => {
    const { user } = await createUser();
    for (let i = 0; i < 6; i += 1) await post('login', { email: user.email, password: 'wrong-password' });
    await User.updateOne({ _id: user._id }, { twoFactorEnabled: true });
    await waitForEmails(1); // failed-login warning
    const message = await askForReset(user.email, 2);
    await post('reset-password', { token: tokenIn(message), newPassword: NEW_PASSWORD });

    const res = await post('login', { email: user.email, password: NEW_PASSWORD });
    expect(res.body).toEqual({ data: { twoFactorRequired: true } });
  });
});

describe('failed login warning', () => {
  test('is sent once, at the fifth failure, only to a real account', async () => {
    const { user } = await createUser();
    for (let i = 0; i < 7; i += 1) {
      await post('login', { email: user.email, password: 'wrong-password' });
      await post('login', { email: 'nobody@example.com', password: 'wrong-password' });
    }
    await settle();
    expect(sentEmails()).toHaveLength(1);
    expect(sentEmails()[0].to[0].email).toBe(user.email);
    expect(sentEmails()[0].subject).toMatch(/failed login/i);
  });
});
