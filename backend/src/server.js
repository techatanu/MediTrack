// API entry point: connects to MongoDB, starts the Express server, and launches background jobs.
import { env } from './config/env.js';
import connectDB from './config/db.js';
import app from './app.js';
import { copyReportsToRecords, describeResult } from './migrations/reportsToRecords.js';
import { startJobs } from './jobs/index.js';
import { handleShutdown } from './shutdown.js';
import { isEmailConfigured } from './services/emailProvider.js';

await connectDB();

if (env.DATA_MODEL === 'v2') {
  const result = await copyReportsToRecords({ apply: true });
  console.log(describeResult(result));
  if (result.problems.length) {
    // Better not to start than to hide someone's records. Render keeps the last version running.
    console.error('Not starting: some reports could not be copied safely. Nothing was deleted.');
    process.exit(1);
  }
}

const server = app.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);
  console.log(`CORS enabled for: ${env.FRONTEND_URL || 'http://localhost:5173'}`);
  if (!isEmailConfigured) {
    console.warn('Email is off: set BREVO_API_KEY, EMAIL_FROM and FRONTEND_URL to turn it on.');
  }
});

handleShutdown(server);
if (env.DATA_MODEL === 'v2' && env.RUN_JOBS) await startJobs();
