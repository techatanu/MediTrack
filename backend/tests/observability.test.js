import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../src/app.js';
import { scrubEvent } from '../src/services/errorTracking.js';
import { logger } from '../src/utils/logger.js';

afterEach(() => jest.restoreAllMocks());

test('each request is logged once with an id, and without addresses that identify anyone', async () => {
  const info = jest.spyOn(logger, 'info').mockImplementation(() => {});
  const res = await request(app).get('/api/reports/65a000000000000000000001?search=diabetes');
  expect(res.headers['x-request-id']).toMatch(/^[\w-]{36}$/);
  expect(info).toHaveBeenCalledTimes(1);
  expect(info.mock.calls[0][0]).toMatchObject({
    requestId: res.headers['x-request-id'], method: 'GET', status: 401, ms: expect.any(Number),
  });
  expect(JSON.stringify(info.mock.calls)).not.toMatch(/diabetes|65a0000|127\.0\.0\.1/);
});

test('error reports keep only the type and the code location', () => {
  const event = scrubEvent({
    event_id: 'e1',
    level: 'error',
    release: 'abc',
    message: 'Patient Asha has HIV',
    user: { id: '1', ip_address: '1.2.3.4' },
    request: { url: '/api/reports?search=hiv', data: { title: 'HIV' }, cookies: { refreshToken: 'x' } },
    breadcrumbs: [{ message: 'HIV' }],
    extra: { title: 'HIV' },
    contexts: { app: { title: 'HIV' } },
    exception: {
      values: [{
        type: 'TypeError',
        value: 'cannot read HIV test of asha@example.com',
        stacktrace: { frames: [{ filename: 'a.js', function: 'f', lineno: 3, vars: { title: 'HIV' }, context_line: 'HIV' }] },
      }],
    },
  });
  expect(event.exception.values[0]).toMatchObject({ type: 'TypeError', stacktrace: { frames: [{ filename: 'a.js', function: 'f', lineno: 3 }] } });
  expect(JSON.stringify(event)).not.toMatch(/HIV|hiv|asha|1\.2\.3\.4|refreshToken/i);
});

test('the app can report its own errors, without their messages', async () => {
  const error = jest.spyOn(logger, 'error').mockImplementation(() => {});
  const res = await request(app)
    .post('/api/client-errors')
    .send({ name: 'TypeError', stack: ['at f (index.js:1:2)'], page: '/reports/:id', message: 'HIV' });
  expect(res.status).toBe(204);
  expect(error.mock.calls[0][0]).toMatchObject({ name: 'TypeError', page: '/reports/:id' });
  expect(JSON.stringify(error.mock.calls)).not.toContain('HIV');
  expect((await request(app).post('/api/client-errors').send({ name: 'x'.repeat(500) })).status).toBe(400);
});

test('the health check says whether the database is connected', async () => {
  const res = await request(app).get('/api/health');
  expect(res.body.data).toMatchObject({ status: 'ok', database: 'disconnected' });
});
