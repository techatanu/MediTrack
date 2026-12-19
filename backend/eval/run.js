// Scores the extractor on the labelled documents and prints every metric.
//   npm run eval            print
//   npm run eval -- --save  also update docs/evaluation.md
import { readFileSync, writeFileSync } from 'node:fs';
import { HARD } from './hard.js';
import { extract } from '../src/services/extract/rules.js';

export const DOCUMENTS = JSON.parse(readFileSync(new URL('./documents.json', import.meta.url)));
const close = (a, b) => a === b || (a !== null && b !== null && Math.abs(a - b) < 0.005);
const sameText = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

const tally = () => ({ right: 0, wrong: 0, missed: 0 });
const single = (counts, found, label, same) => {
  if (found && same(found, label)) counts.right += 1;
  else {
    if (found) counts.wrong += 1;
    if (label) counts.missed += 1;
  }
};
// Each labelled row can be matched once.
const rows = (counts, found, labels, same) => {
  const left = [...labels];
  for (const row of found) {
    const at = left.findIndex((label) => same(row, label));
    if (at < 0) counts.wrong += 1;
    else {
      counts.right += 1;
      left.splice(at, 1);
    }
  }
  counts.missed += left.length;
};

export const evaluate = (extractor, documents = DOCUMENTS) => {
  const fields = Object.fromEntries(
    ['date', 'doctor', 'hospital', 'lab value + unit', 'lab reference range', 'medicine name + strength', 'medicine frequency', 'medicine duration'].map((f) => [f, tally()])
  );
  const confusion = {};
  let typesRight = 0;
  for (const { text, labels } of documents) {
    const found = extractor([{ page: 1, text }]);
    confusion[labels.type] ??= {};
    confusion[labels.type][found.type] = (confusion[labels.type][found.type] ?? 0) + 1;
    if (found.type === labels.type) typesRight += 1;
    for (const field of ['date', 'doctor', 'hospital']) single(fields[field], found[field], labels[field], sameText);
    const sameLab = (a, b) => a.test === b.test && close(a.value, b.value) && a.unit === b.unit;
    rows(fields['lab value + unit'], found.labs, labels.labs, sameLab);
    rows(fields['lab reference range'], found.labs, labels.labs, (a, b) => a.test === b.test && close(a.low, b.low) && close(a.high, b.high));
    const sameMedicine = (a, b) => sameText(a.name, b.name) && sameText(a.strength, b.strength);
    rows(fields['medicine name + strength'], found.medicines, labels.medicines, sameMedicine);
    for (const field of ['frequency', 'duration']) {
      rows(fields[`medicine ${field}`], found.medicines, labels.medicines, (a, b) => sameMedicine(a, b) && sameText(a[field], b[field]));
    }
  }
  const scores = Object.entries(fields).map(([field, { right, wrong, missed }]) => {
    const precision = right / (right + wrong || 1);
    const recall = right / (right + missed || 1);
    return { field, right, wrong, missed, precision, recall, f1: (2 * precision * recall) / (precision + recall || 1) };
  });
  return { documents: documents.length, typeAccuracy: typesRight / documents.length, confusion, scores };
};

const report = ({ documents, typeAccuracy, confusion, scores }) => {
  const n = (x) => x.toFixed(3);
  return [
    `Documents: ${documents}. Document type accuracy: ${n(typeAccuracy)}`,
    '',
    '| Field | Precision | Recall | F1 | Right | Wrong | Missed |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...scores.map((s) => `| ${s.field} | ${n(s.precision)} | ${n(s.recall)} | ${n(s.f1)} | ${s.right} | ${s.wrong} | ${s.missed} |`),
    '',
    'Document types, actual then guessed:',
    '',
    ...Object.entries(confusion).map(([type, guesses]) => `- ${type}: ${Object.entries(guesses).map(([g, c]) => `${g} ${c}`).join(', ')}`),
  ].join('\n');
};

if (process.argv[1]?.endsWith('eval/run.js')) {
  const text = `### Hand-written, harder documents\n\n${report(evaluate(extract, HARD))}\n\n### Generated, clean documents\n\n${report(evaluate(extract))}`;
  console.log(text);
  if (process.argv.includes('--save')) {
    const file = new URL('../../docs/evaluation.md', import.meta.url);
    const page = readFileSync(file, 'utf8');
    writeFileSync(file, page.replace(/(<!-- results -->\n)[\s\S]*(\n<!-- \/results -->)/, (_, a, b) => `${a}\n${text}\n${b}`));
  }
}
