// Copies old Reports to the new Record, File and Profile collections and checks every copy.
// Dry run by default; pass --apply to write. Reports themselves are never changed.
//   node scripts/copy-reports-to-records.js [--apply]
// The server does the same at startup with DATA_MODEL=v2. This script is for a dry run, or
// for rehearsing on a restored backup. Don't --apply to a database still serving v1: later
// edits and deletions there would not reach the copies.
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { copyReportsToRecords, describeResult } from '../src/migrations/reportsToRecords.js';

const apply = process.argv.includes('--apply');

await mongoose.connect(env.MONGO_URI, { autoIndex: apply, autoCreate: apply });
const result = await copyReportsToRecords({ apply });
console.log(describeResult(result));
if (!apply) console.log('Dry run: nothing was written. Pass --apply to copy.');
await mongoose.disconnect();

if (result.problems.length) process.exitCode = 1;
