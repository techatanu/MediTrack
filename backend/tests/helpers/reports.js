// Seeds and reads reports in whichever data model the tests are running against.
import File from '../../src/models/File.js';
import Record from '../../src/models/Record.js';
import Report from '../../src/models/Report.js';
import { copyReportsToRecords } from '../../src/migrations/reportsToRecords.js';

export const isV2 = process.env.DATA_MODEL === 'v2';

// In v2, seeds an old report and migrates it, so the API is tested on migrated data.
export const seedReports = async (docs) => {
  const reports = await Report.insertMany(docs);
  if (isV2) {
    const { problems } = await copyReportsToRecords({ apply: true });
    if (problems.length) throw new Error(problems.join('\n'));
  }
  return reports;
};

export const seedReport = async (doc) => (await seedReports([doc]))[0];

/** What is stored for a report, or null. */
export const storedReport = async (id) => {
  if (!isV2) return Report.findById(id).lean();
  const record = await Record.findById(id).lean();
  const file = await File.findOne({ record: id }).lean();
  return record && { ...record, file: file?.stored, fileUrl: file?.legacyUrl };
};

export const countReports = (filter) => (isV2 ? Record : Report).countDocuments(filter);
