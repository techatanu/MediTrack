// The Vercel entry (backend/index.js), which connects on the first request instead of at startup.
import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongod;
let createServerlessApp;
let app;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { args: ['--nounixsocket'] } });
  process.env.MONGO_URI = mongod.getUri(); // before src/config/env.js reads it
  ({ default: app, createServerlessApp } = await import('../index.js'));
});

afterEach(async () => {
  jest.restoreAllMocks();
  await mongoose.disconnect();
});

afterAll(async () => {
  await mongod?.stop();
});

test('several first requests share one connection attempt, then get normal answers', async () => {
  const connect = jest.spyOn(mongoose, 'connect');
  const responses = await Promise.all([1, 2, 3, 4, 5].map(() => request(app).get('/api/health')));

  for (const res of responses) {
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'ok', database: 'connected' });
    expect(res.headers['x-powered-by']).toBeUndefined();
  }
  expect((await request(app).get('/api/nope')).body).toEqual({
    error: { message: 'Route not found' },
  });
  expect(connect).toHaveBeenCalledTimes(1);
  expect(connect).toHaveBeenCalledWith(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 5,
  });
});

test('a failed connection is a 503 that reveals nothing, and the next request tries again', async () => {
  const exit = jest.spyOn(process, 'exit').mockImplementation(() => {});
  const connect = jest
    .fn(() => mongoose.connect(process.env.MONGO_URI))
    .mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND secret-cluster.mongodb.net'));
  const flaky = createServerlessApp(connect);

  const failed = await request(flaky).get('/api/health');
  expect(failed.status).toBe(503);
  expect(failed.body).toEqual({ error: { message: expect.any(String) } });
  expect(JSON.stringify([failed.body, failed.headers])).not.toMatch(
    /secret-cluster|ENOTFOUND|mongodb/i,
  );
  expect(failed.headers['x-content-type-options']).toBe('nosniff');
  expect(failed.headers['strict-transport-security']).toBeDefined();
  expect(failed.headers['x-powered-by']).toBeUndefined();
  expect(exit).not.toHaveBeenCalled();

  const next = await request(flaky).get('/api/health');
  expect(next.status).toBe(200);
  expect(next.body.data.database).toBe('connected');
  expect(connect).toHaveBeenCalledTimes(2);
});
