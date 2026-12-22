// Vercel entry point. A function has no startup step, so it connects to MongoDB on the first
// request. Render and Docker use src/server.js.
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './src/config/env.js';
import './src/config/db.js'; // logs when the connection drops and returns
import app from './src/app.js';
import { errorInfo, logger } from './src/utils/logger.js';

const connectToDatabase = () =>
  mongoose.connect(env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000, // someone is waiting for the answer
    maxPoolSize: 5, // each instance has its own pool, and Atlas's free tier allows 500 connections
  });

export const createServerlessApp = (connect = connectToDatabase) => {
  let connection; // shared by every request this instance handles
  const securityHeaders = helmet();
  const server = express();
  server.disable('x-powered-by');

  server.use(async (req, res, next) => {
    connection ??= connect();
    try {
      await connection;
    } catch (err) {
      connection = undefined; // so the next request tries again
      // Not the message: it can contain the address of the database.
      logger.error(errorInfo(err), 'Could not connect to MongoDB');
      return securityHeaders(req, res, () => {
        res
          .status(503)
          .json({ error: { message: 'Service is temporarily unavailable. Please try again.' } });
      });
    }
    next();
  });
  server.use(app);
  return server;
};

if (env.DATA_MODEL === 'v2') {
  logger.warn(
    'DATA_MODEL=v2: background jobs and the copying of old reports do not run on this entry',
  );
}

export default createServerlessApp();
