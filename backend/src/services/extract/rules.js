// Reads lab values, medicines and the basics out of a document's text with plain rules. No AI,
// and nothing leaves this server. Everything it finds is only a suggestion until the user has
// checked it. `npm run eval` measures how well it does.
import { LAB_TESTS } from './labTests.js';

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const unitKey = (unit) => unit.toLowerCase().replace(/μ/g, 'µ').replace(/\s/g, '');
const NUMBER = String.raw`\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?`;
const toNumber = (text) => Number(text.replace(/,/g, ''));

// --- Lab values

// Longest names first, so "total cholesterol" wins over a shorter name inside it.
const NAMES = LAB_TESTS.flatMap((entry) => entry.names.map((name) => ({ entry, name }))).sort(
  (a, b) => b.name.length - a.name.length
);
const nameAtStart = (line) => {
  for (const { entry, name } of NAMES) {
    // Short names are also written with dots, like S.G.P.T.
    const write = (word) => (word.length <= 4 ? [...word].map(escape).join(String.raw`\.?`) : escape(word));
    const words = name.split(' ').map(write).join(String.raw`[\s,.()-]*`);
    const match = new RegExp(String.raw`^[\W\d]{0,4}?(?:s\.\s*)?${words}(?![a-z\d])`, 'i').exec(line);
    if (match) return { entry, rest: line.slice(match[0].length) };
  }
  return null;
};

const RANGES = [
  { pattern: new RegExp(String.raw`(${NUMBER})\s*(?:-|–|to)\s*(${NUMBER})`, 'i'), read: (m) => [toNumber(m[1]), toNumber(m[2])] },
  { pattern: new RegExp(String.raw`(?:<=?|up\s*to|less than|below)\s*(${NUMBER})`, 'i'), read: (m) => [null, toNumber(m[1])] },
  { pattern: new RegExp(String.raw`(?:>=?|more than|above)\s*(${NUMBER})`, 'i'), read: (m) => [toNumber(m[1]), null] },
];

const readLab = ({ entry, rest }, page) => {
  // A bracket straight after the name repeats it, as in "SGPT (ALT)" or "Vitamin D (25-OH)".
  let text = rest.replace(/^\s*\((?![^)]*(?:\s-\s|\bto\b|<|>))[^)]*\)/i, ' ');
  let low = null;
  let high = null;
  for (const { pattern, read } of RANGES) {
    const match = pattern.exec(text);
    if (!match) continue;
    [low, high] = read(match);
    text = text.replace(match[0], ' ');
    break;
  }
  const units = [...entry.units].sort((a, b) => b.length - a.length);
  const normalised = text.replace(/μ/g, 'µ');
  let unit = null;
  let value = null;
  for (const candidate of units) {
    const written = new RegExp(String.raw`${escape(candidate)}(?![a-z])`, 'i').exec(normalised);
    if (!written) continue;
    unit = candidate;
    // The number right before its unit is the result: "TSH 3rd Generation 6.84 uIU/mL".
    value = new RegExp(String.raw`(?<![\w.])(${NUMBER})\s*(?:[HL*]\s*)?$`).exec(normalised.slice(0, written.index));
    text = `${normalised.slice(0, written.index)} ${normalised.slice(written.index + candidate.length)}`;
    break;
  }
  value ??= new RegExp(String.raw`(?<![\w.])(${NUMBER})(?![\w.])`).exec(text);
  if (!value) return null;
  return {
    test: entry.test,
    value: toNumber(value[1]),
    unit: unit && (unitKey(unit) === 'uiu/ml' ? 'µIU/mL' : unit),
    low: low || null, // "0 - 200" only has an upper limit
    high,
    page,
    sure: Boolean(unit) && (low !== null || high !== null),
  };
};

const findLabs = (lines, page) => {
  const found = [];
  // Some reports put two results side by side on one line.
  const parts = lines.flatMap((line) => {
    const pieces = line.split(/\s{2,}/);
    return pieces.length > 1 && pieces.slice(1).some((p) => nameAtStart(p)) ? pieces : [line];
  });
  parts.forEach((line, i) => {
    const named = nameAtStart(line);
    if (!named) return;
    // Some layouts put the value, then the normal range, on the lines after.
    const next = /^\s*(?:result\b|[\d<>])/i.test(parts[i + 1] ?? '') ? parts.slice(i + 1, i + 3).join(' ') : null;
    const lab = readLab(named, page) ?? (next ? readLab({ ...named, rest: next }, page) : null);
    if (lab && !found.some((f) => f.test === lab.test && f.value === lab.value)) found.push(lab);
  });
  return found;
};

// --- Medicines

const FORM = String.raw`(?:t(?=\.)|tab(?:let)?s?|cap(?:sule)?s?|syp|syrup|inj(?:ection)?|drops?|oint(?:ment)?)\b\.?`;
const STRENGTH = String.raw`\d+(?:\.\d+)?\s*(?:mcg|mg|gm|g|iu|%)(?:\s*/\s*\d*\s*ml)?`;
const FREQUENCY = String.raw`\b\d\s?-\s?\d\s?-\s?\d(?:-\d)?(?!\d)|\b(?:OD|BD|BID|TDS|TID|QID|HS|SOS)\b|(?:once|twice|thrice|three times|four times)\s*(?:a\s*day|daily)`;
const START = String.raw`^\s*(?:\d+[.)]\s*|[-•*]\s*)?`;
const NAME = String.raw`[a-z][a-z-]{2,}(?:\s+(?!\d)[a-z][a-z-]*){0,2}?`;
const MEDICINES = [
  // With a strength: "Tab. Metformin 500 mg 1-0-1".
  new RegExp(String.raw`${START}(${FORM})?\s*(${NAME})\s+(${STRENGTH})(?![/\w])(.*)$`, 'i'),
  // A brand with a bare number, or none: "Tab Dolo 650 1-1-1", "Cap Becosules 0-1-0". Needs the form.
  new RegExp(String.raw`${START}(${FORM})\s*(${NAME})(?:\s+(\d{2,4})(?=\s))?(\s.*)$`, 'i'),
];
const titleCase = (name) => (name === name.toUpperCase() ? name[0] + name.slice(1).toLowerCase() : name);

const readMedicine = (line, page) => {
  if (nameAtStart(line)) return null;
  const [withStrength, brandOnly] = MEDICINES.map((pattern) => pattern.exec(line));
  const match = withStrength ?? brandOnly;
  if (!match) return null;
  const [, form, name, strength = null, rest] = match;
  const frequency = new RegExp(FREQUENCY, 'i').exec(rest)?.[0];
  // Otherwise "lesion 5 mm" or "tablet given" would count.
  if (!frequency && !(form && withStrength)) return null;
  const duration = /(\d+)\s*(day|week|month)s?\b/i.exec(rest);
  return {
    name: titleCase(name),
    strength: strength && strength.replace(/^([\d.]+)\s*([a-z%]+)$/i, (_, n, unit) => `${n} ${unit.toLowerCase()}`),
    frequency: frequency?.replace(/\s*-\s*/g, '-') ?? null,
    duration: duration ? `${duration[1]} ${duration[2].toLowerCase()}s` : null,
    page,
    sure: Boolean(form && withStrength && frequency && duration),
  };
};

// --- Date, doctor, hospital and type

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DATES = [
  { pattern: /\b(\d{4})-(\d{2})-(\d{2})\b/, read: (m) => [m[1], m[2], m[3]] },
  { pattern: /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/, read: (m) => [m[3], m[2], m[1]] }, // day first, as in India
  { pattern: /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2})\b/, read: (m) => [`20${m[3]}`, m[2], m[1]] },
  {
    pattern: new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+(${MONTHS.join('|')})[a-z]*[\s,-]+(\d{4}|\d{2})\b`, 'i'),
    read: (m) => [m[3].length === 2 ? `20${m[3]}` : m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, m[1]],
  },
];
const readDate = (line) => {
  for (const { pattern, read } of DATES) {
    const match = pattern.exec(line);
    if (!match) continue;
    const [y, m, d] = read(match).map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCMonth() === m - 1 && date.getUTCDate() === d && y >= 1950 && date <= new Date()) {
      return date.toISOString().slice(0, 10);
    }
  }
  return null;
};
// Which date is the document's own, best first.
const DATE_LABELS = [/discharge|\bDOD\b/i, /collect/i, /report(ed)?\b.*\b(date|on)|date.*report/i, /visit|consult|invoice/i, /^\s*date\b/i];
const NOT_THE_DATE = /birth|\bdob\b|due|next|valid|expir/i;
const findDate = (lines) => {
  const dated = lines.filter((l) => !NOT_THE_DATE.test(l)).map((line) => ({ line, date: readDate(line) })).filter((d) => d.date);
  for (const label of DATE_LABELS) {
    const match = dated.find(({ line }) => label.test(line));
    if (match) return match.date;
  }
  return dated[0]?.date ?? null;
};

const findDoctor = (lines) => {
  for (const line of lines) {
    const match = /\bDr\.?\s*((?:[A-Z]\.? ?){0,2}[A-Z][a-z]+(?: [A-Z][a-z]+){0,2})/.exec(line);
    if (match) return match[1].trim();
  }
  return null;
};
const findHospital = (lines) =>
  lines.slice(0, 8).map((l) => l.trim())
    .find((l) => l.length < 70 && /\b(hospitals?|clinic|diagnostics?|laborator(y|ies)|nursing home|medical cent(re|er)|path ?labs?)\b/i.test(l) && !/^(department|ref|patient)/i.test(l)) ?? null;

const TYPE_WORDS = [
  ['Discharge', /discharge (?:summary|card)|date of discharge|date of admission|\bDO[AD]\b/gi, 4],
  ['Vaccination', /vaccin|immuni[sz]ation|\bdose \d/gi, 3],
  ['Consultation', /consultation note|\bopd\b|patient complains|\bplan:/gi, 2],
  ['Bill', /invoice|total amount|\breceipt\b|gst|amount paid/gi, 3],
  ['Imaging', /x-?ray|ultrasound|sonography|\bmri\b|\bct scan|impression:|radiolog/gi, 2],
  ['Lab', /reference (range|interval)|ref\. interval|sample collected|investigation|specimen|patholog|laboratory medicine/gi, 2],
  ['Prescription', /^\s*rx\b/gim, 4],
];

/**
 * @param {{ page: number, text: string }[]} pages
 * @returns {{ type, date, doctor, hospital, labs, medicines }} null or empty where nothing was found;
 *   `sure` is false on rows the user should look at twice
 */
export const extract = (pages) => {
  const perPage = pages.map(({ page, text }) => ({ page, lines: text.split('\n').filter((l) => l.trim()) }));
  const lines = perPage.flatMap((p) => p.lines);
  const all = lines.join('\n');
  const labs = perPage.flatMap((p) => findLabs(p.lines, p.page)).slice(0, 100);
  const medicines = perPage.flatMap((p) => p.lines.map((l) => readMedicine(l, p.page)).filter(Boolean)).slice(0, 50);

  const scores = TYPE_WORDS.map(([type, words, weight]) => [type, (all.match(words) ?? []).length * weight]);
  scores.push(['Lab', labs.length * 2], ['Prescription', medicines.length * 2]);
  const totals = new Map();
  for (const [type, score] of scores) totals.set(type, (totals.get(type) ?? 0) + score);
  const [type, score] = [...totals].sort((a, b) => b[1] - a[1])[0];

  return {
    type: score > 0 ? type : null,
    date: findDate(lines),
    doctor: findDoctor(lines),
    hospital: findHospital(lines),
    labs,
    medicines,
  };
};
