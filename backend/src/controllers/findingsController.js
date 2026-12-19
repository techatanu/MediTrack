import * as profiles from '../repositories/profiles.js';
import { confirmedFindings, getFindings, saveFindings } from '../repositories/reportsV2.js';
import { audit } from '../services/audit.js';
import HttpError from '../utils/httpError.js';

const notFound = () => new HttpError(404, 'Report not found');

export const readFindings = async (req, res) => {
  const findings = await getFindings(req.user, req.valid.params.id);
  if (!findings) throw notFound();
  res.json({ data: findings });
};

export const confirmFindings = async (req, res) => {
  const { id } = req.valid.params;
  if (!(await saveFindings(req.user, id, req.valid.body))) throw notFound();
  await audit(req, 'record.update', { record: id });
  res.json({ data: await getFindings(req.user, id) });
};

const isAbnormal = ({ value, low, high }) => (low != null && value < low) || (high != null && value > high);

/** Everything confirmed for one person: each test over time, and their medicines. */
export const healthSummary = async (req, res) => {
  const { profile } = req.valid.query;
  if (!(await profiles.get(req.user, 'read', profile))) throw new HttpError(404, 'Profile not found');
  const found = await confirmedFindings(req.user, profile);
  await audit(req, 'summary.view');

  const tests = new Map();
  const medicines = [];
  for (const record of found) {
    const from = { record: record._id, title: record.title, date: record.reportDate };
    for (const lab of record.labs ?? []) {
      // Values in different units can't share a line on a chart.
      const key = `${lab.test.toLowerCase()}|${lab.unit ?? ''}`;
      if (!tests.has(key)) tests.set(key, { test: lab.test, unit: lab.unit ?? null, results: [] });
      const { value, low = null, high = null } = lab;
      tests.get(key).results.push({ value, low, high, abnormal: isAbnormal(lab), ...from });
    }
    for (const { name, strength, frequency, duration } of record.medicines ?? []) {
      medicines.push({ name, strength, frequency, duration, ...from });
    }
  }
  res.json({
    data: {
      tests: [...tests.values()].map((t) => ({ ...t, results: t.results.reverse() })), // oldest first
      medicines,
    },
  });
};
