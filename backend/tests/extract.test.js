import { evaluate } from '../eval/run.js';
import { HARD } from '../eval/hard.js';
import { extract } from '../src/services/extract/rules.js';

const read = (text) => extract([{ page: 1, text }]);

// Fails if a change makes reading worse. Raise these when it gets better; docs/evaluation.md
// explains why the numbers look better than real life.
test.each([
  ['clean documents', undefined, { labs: 0.99, medicines: 0.99 }],
  ['harder documents', HARD, { labs: 0.99, medicines: 0.85 }],
])('quality on %s does not drop', (_, documents, least) => {
  const { scores } = evaluate(extract, documents);
  const f1 = (field) => scores.find((s) => s.field === field).f1;
  expect(f1('lab value + unit')).toBeGreaterThanOrEqual(least.labs);
  expect(f1('medicine name + strength')).toBeGreaterThanOrEqual(least.medicines);
});

describe('mistakes that would be dangerous', () => {
  test('a number in the name of a test is not its result', () => {
    expect(read('TSH 3rd Generation 6.84 uIU/mL 0.27-4.20').labs[0].value).toBe(6.84);
    expect(read('25-Hydroxy Vitamin D 12.5 ng/mL 30 - 100').labs[0].value).toBe(12.5);
    expect(read('Glycosylated Hemoglobin HbA1c').labs).toEqual([]);
  });
  test('a duration is not part of the dose pattern', () => {
    expect(read('T. Telma 40 mg 1-0-0 - 30 days').medicines[0]).toMatchObject({ frequency: '1-0-0', duration: '30 days' });
  });
  test('sizes in a scan are not medicines', () => {
    expect(read('No focal lesion 5 mm seen. Liver measures 13.5 cm').medicines).toEqual([]);
  });
  test('a missing unit or range is marked to look at twice', () => {
    expect(read('TSH 6.84').labs[0]).toMatchObject({ unit: null, sure: false });
  });
  test('a date of birth, a due date or a future date is not the date of the document', () => {
    expect(read('DOB: 01/02/1980\nNext dose due: 01/02/2020\nDate: 01/02/2999').date).toBeNull();
  });
  test('a long hostile line does not hang the server', () => {
    const started = Date.now();
    read(`Tab ${'a '.repeat(20000)}\n${'1-'.repeat(20000)}\nTSH ${'1,'.repeat(20000)}`);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
