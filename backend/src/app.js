import express from 'express';
import mongoose from 'mongoose';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { isAllowedOrigin } from './config/origins.js';
import userRoutes from './routes/users.js';
import reportRoutes from './routes/reports.js';
import localFileRoutes from './routes/localFiles.js';
import profileRoutes from './routes/profiles.js';
import summaryRoutes from './routes/summary.js';
import shareRoutes from './routes/shares.js';
import sharedRoutes from './routes/shared.js';
import uploadRoutes from './routes/uploads.js';
import doctorRoutes from './routes/doctors.js';
import requestLog from './middleware/requestLog.js';
import clientErrorRoutes from './routes/clientErrors.js';
import { logger } from './utils/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

// Defence in depth against query-operator injection: any `$`-key object reaching a
// filter is treated as a literal value unless wrapped in mongoose.trusted().
mongoose.set('sanitizeFilter', true);

const app = express();
app.set('trust proxy', env.TRUST_PROXY);

app.use(requestLog);
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    // Requests without an Origin (curl, server-to-server) aren't subject to CORS.
    if (!origin || isAllowedOrigin(origin)) {
      return callback(null, true);
    }
    logger.warn('Blocked a request from another site');
    callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true, // the refresh cookie, when the frontend runs on another port locally
  optionsSuccessStatus: 200
}));
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));


app.use('/api/users', userRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/client-errors', clientErrorRoutes);
if (env.DATA_MODEL === 'v2') {
  app.use('/api/profiles', profileRoutes);
  app.use('/api/uploads', uploadRoutes);
  app.use('/api/summary', summaryRoutes);
  app.use('/api/shares', shareRoutes);
  app.use('/api/shared', sharedRoutes);
}
if (env.STORAGE_DIR) app.use('/api/local-files', localFileRoutes);

const health = (req, res) => {
  res.json({
    data: {
      status: 'ok',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      commit: process.env.RENDER_GIT_COMMIT ?? process.env.VERCEL_GIT_COMMIT_SHA, // set by the host
      timestamp: new Date().toISOString(),
    },
  });
};
app.get('/', health);
app.get('/api/health', health);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
