// Writes eval/documents.json: made-up medical documents with the right answers beside them.
// Every person, doctor, hospital and value is invented. Seeded, so it always writes the same.
//   node eval/generate.js
import { writeFileSync } from 'node:fs';

let seed = 20261219;
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const pick = (list) => list[Math.floor(random() * list.length)];
const some = (list, n) => [...list].map((x) => [random(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).map(([, x]) => x);
const between = (low, high, digits) => Number((low + random() * (high - low)).toFixed(digits));
const pad = (n) => String(n).padStart(2, '0');

const DOCTORS = ['Anita Sen', 'Rohit Verma', 'S. Krishnan', 'Farah Khan', 'Debasish Roy', 'Meera Iyer'];
const PLACES = ['Sunrise Hospital', 'City Care Clinic', 'Nirmal Diagnostics', 'Green Valley Hospital', 'Apex Pathology Laboratory'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// [answer, names used on reports, unit, normal low, normal high, lowest, highest, digits]
const TESTS = [
  ['HbA1c', ['HbA1c', 'Glycated Haemoglobin (HbA1c)', 'HBA1C'], '%', 4, 5.6, 4.5, 11, 1],
  ['TSH', ['TSH', 'Thyroid Stimulating Hormone', 'TSH (Ultrasensitive)'], 'µIU/mL', 0.4, 4.2, 0.1, 12, 2],
  ['Haemoglobin', ['Haemoglobin', 'Hemoglobin', 'Haemoglobin (Hb)'], 'g/dL', 12, 16, 7, 18, 1],
  ['Fasting glucose', ['Fasting Blood Sugar', 'Glucose, Fasting', 'FBS'], 'mg/dL', 70, 100, 60, 260, 0],
  ['Creatinine', ['Creatinine', 'Serum Creatinine', 'Creatinine, Serum'], 'mg/dL', 0.6, 1.3, 0.4, 4, 2],
  ['Total cholesterol', ['Total Cholesterol', 'Cholesterol, Total'], 'mg/dL', 0, 200, 110, 320, 0],
  ['LDL cholesterol', ['LDL Cholesterol', 'LDL'], 'mg/dL', 0, 100, 40, 220, 0],
  ['Vitamin D', ['Vitamin D (25-OH)', '25-Hydroxy Vitamin D'], 'ng/mL', 30, 100, 5, 110, 1],
  ['Platelets', ['Platelet Count', 'Platelets'], 'x10^3/µL', 150, 410, 40, 600, 0],
  ['ALT (SGPT)', ['SGPT (ALT)', 'ALT', 'SGPT'], 'U/L', 7, 45, 5, 300, 0],
];
const MEDICINES = [['Metformin', '500 mg'], ['Amlodipine', '5 mg'], ['Azithromycin', '500 mg'], ['Paracetamol', '650 mg'], ['Thyroxine', '50 mcg'], ['Pantoprazole', '40 mg'], ['Atorvastatin', '10 mg'], ['Cetirizine', '10 mg']];
const FREQUENCIES = ['1-0-1', '1-0-0', '0-0-1', '1-1-1', 'OD', 'BD', 'TDS', 'twice daily', 'once daily'];

const makeDate = () => ({ y: 2023 + Math.floor(random() * 4), m: 1 + Math.floor(random() * 12), d: 1 + Math.floor(random() * 28) });
const iso = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;
const write = ({ y, m, d }) =>
  pick([`${pad(d)}/${pad(m)}/${y}`, `${pad(d)}-${pad(m)}-${y}`, `${d} ${MONTHS[m - 1]} ${y}`, `${pad(d)}-${MONTHS[m - 1]}-${y}`, iso({ y, m, d })]);

const lab = () => {
  const date = makeDate();
  const doctor = pick(DOCTORS);
  const hospital = pick(PLACES);
  const layout = Math.floor(random() * 4);
  const rows = some(TESTS, 2 + Math.floor(random() * 4)).map(([test, names, unit, low, high, min, max, digits]) => {
    const value = between(min, max, digits);
    const name = pick(names);
    const range = low === 0 ? pick([`< ${high}`, `Up to ${high}`, `0 - ${high}`]) : pick([`${low} - ${high}`, `${low}-${high}`, `${low} to ${high}`]);
    const flag = value > high ? ' H' : value < low ? ' L' : '';
    const line = [
      `${name} ${value}${flag} ${unit} ${range}`,
      `${name} : ${value} ${unit} (${range})`,
      `${name}\n${value} ${unit} ${range}`, // the value on its own line
      `${name} ${range} ${unit} ${value}`, // the range before the result
    ][layout];
    return { line, label: { test, value, unit, low: low || null, high } };
  });
  const text = [
    hospital,
    'Department of Laboratory Medicine',
    `Patient Name: Test Person Age: ${20 + Math.floor(random() * 60)} Years`,
    `Ref. By: Dr. ${doctor}`,
    `Sample Collected: ${write(date)} 08:${pad(Math.floor(random() * 60))}`,
    ['Test Result Unit Reference Range', 'Investigation Report', 'Test Name Result Unit Biological Ref. Interval', 'Test Reference Range Unit Result'][layout],
    ...rows.map((r) => r.line),
    'Interpretation: Values should be read along with clinical findings.',
    '*** End of Report ***',
  ].join('\n');
  return { text, labels: { type: 'Lab', date: iso(date), doctor, hospital, labs: rows.map((r) => r.label), medicines: [] } };
};

const prescription = () => {
  const date = makeDate();
  const doctor = pick(DOCTORS);
  const hospital = pick(PLACES.slice(0, 2));
  const layout = Math.floor(random() * 3);
  const rows = some(MEDICINES, 1 + Math.floor(random() * 4)).map(([name, strength], i) => {
    const frequency = pick(FREQUENCIES);
    const days = pick([3, 5, 7, 10, 30]);
    const line = [
      `${i + 1}. Tab. ${name} ${strength} ${frequency} x ${days} days`,
      `Tab ${name.toUpperCase()} ${strength.replace(' ', '')} - ${frequency} - for ${days} days after food`,
      `${name} ${strength}, ${frequency}, ${days} days`,
    ][layout];
    return { line, label: { name, strength, frequency, duration: `${days} days` } };
  });
  const text = [
    hospital,
    `Dr. ${doctor}, MBBS, MD`,
    `Reg. No. ${10000 + Math.floor(random() * 80000)}`,
    `Date: ${write(date)}`,
    `BP: ${110 + Math.floor(random() * 50)}/${70 + Math.floor(random() * 25)} Weight: ${45 + Math.floor(random() * 45)} kg`,
    'Rx',
    ...rows.map((r) => r.line),
    'Drink plenty of water. Review after 2 weeks.',
  ].join('\n');
  return { text, labels: { type: 'Prescription', date: iso(date), doctor, hospital, labs: [], medicines: rows.map((r) => r.label) } };
};

const imaging = () => {
  const date = makeDate();
  const doctor = pick(DOCTORS);
  const hospital = pick(PLACES);
  const study = pick(['CHEST X-RAY PA VIEW', 'ULTRASOUND WHOLE ABDOMEN', 'MRI BRAIN PLAIN', 'CT SCAN OF THORAX']);
  const text = [hospital, study, `Date: ${write(date)}`, `Referred by: Dr. ${doctor}`, 'Findings: Both lung fields are clear. The liver measures 13.5 cm. No focal lesion 5 mm or larger is seen.', 'Impression: No significant abnormality detected.'].join('\n');
  return { text, labels: { type: 'Imaging', date: iso(date), doctor, hospital, labs: [], medicines: [] } };
};

const discharge = () => {
  const out = makeDate();
  const admitted = { ...out, d: Math.max(1, out.d - 3) };
  const doctor = pick(DOCTORS);
  const hospital = pick([PLACES[0], PLACES[3]]);
  const [name, strength] = pick(MEDICINES);
  const text = [hospital, 'DISCHARGE SUMMARY', `Date of Admission: ${write(admitted)}`, `Date of Discharge: ${write(out)}`, `Consultant: Dr. ${doctor}`, 'Diagnosis: Acute gastroenteritis', 'Course in hospital: Treated with IV fluids for 3 days and improved.', 'Advice on discharge:', `Tab. ${name} ${strength} BD x 5 days`].join('\n');
  return { text, labels: { type: 'Discharge', date: iso(out), doctor, hospital, labs: [], medicines: [{ name, strength, frequency: 'BD', duration: '5 days' }] } };
};

const other = () => {
  const date = makeDate();
  const hospital = pick(PLACES);
  const [type, lines] = pick([
    ['Bill', [`TAX INVOICE`, `Invoice Date: ${write(date)}`, 'Consultation 1 800.00', 'Total Amount: Rs. 800.00', 'Paid by card']],
    ['Vaccination', ['VACCINATION CERTIFICATE', `Date: ${write(date)}`, 'Vaccine: Influenza, Dose 1', 'Next dose due after 12 months']],
  ]);
  return { text: [hospital, ...lines].join('\n'), labels: { type, date: iso(date), doctor: null, hospital, labs: [], medicines: [] } };
};

const documents = [[lab, 28], [prescription, 18], [imaging, 6], [discharge, 4], [other, 4]].flatMap(([make, n]) => Array.from({ length: n }, make));
writeFileSync(new URL('./documents.json', import.meta.url), `${JSON.stringify(documents.map((d, i) => ({ id: i + 1, ...d })), null, 1)}\n`);
console.log(`Wrote ${documents.length} documents`);
