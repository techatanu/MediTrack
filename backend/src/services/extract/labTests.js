// Tests the app recognises, the names reports use for them, and the units they come in.
// `names` are matched without regard to case, spaces or punctuation.
const MG = ['mg/dL'];
const IU = ['U/L', 'IU/L'];
export const LAB_TESTS = [
  { test: 'HbA1c', names: ['hba1c', 'glycated haemoglobin', 'glycated hemoglobin', 'glycosylated hemoglobin', 'glycosylated haemoglobin'], units: ['%', 'mmol/mol'] },
  { test: 'Fasting glucose', names: ['fasting blood sugar', 'fasting blood glucose', 'fasting plasma glucose', 'glucose fasting', 'fbs', 'blood sugar fasting'], units: ['mg/dL', 'mmol/L'] },
  { test: 'Glucose after food', names: ['post prandial blood sugar', 'postprandial glucose', 'glucose pp', 'ppbs', 'glucose post prandial'], units: ['mg/dL', 'mmol/L'] },
  { test: 'TSH', names: ['tsh', 'thyroid stimulating hormone'], units: ['µIU/mL', 'uIU/mL', 'mIU/L', 'mIU/mL'] },
  { test: 'Free T4', names: ['free t4', 'ft4', 'free thyroxine'], units: ['ng/dL', 'pmol/L'] },
  { test: 'Free T3', names: ['free t3', 'ft3'], units: ['pg/mL', 'pmol/L'] },
  { test: 'Haemoglobin', names: ['haemoglobin', 'hemoglobin', 'hb'], units: ['g/dL', 'gm/dL', 'g%', 'gm%'] },
  { test: 'White blood cells', names: ['total leucocyte count', 'total leukocyte count', 'wbc count', 'wbc', 'tlc'], units: ['/cumm', 'cells/cumm', '/µL', 'x10^3/µL'] },
  { test: 'Platelets', names: ['platelet count', 'platelets'], units: ['x10^3/µL', 'lakhs/cumm', 'lakh/cumm', '/cumm', '/µL'] },
  { test: 'Creatinine', names: ['serum creatinine', 'creatinine serum', 'creatinine'], units: ['mg/dL', 'µmol/L'] },
  { test: 'Urea', names: ['blood urea', 'urea'], units: MG },
  { test: 'Uric acid', names: ['uric acid', 'serum uric acid'], units: MG },
  { test: 'Total cholesterol', names: ['total cholesterol', 'cholesterol total'], units: ['mg/dL', 'mmol/L'] },
  { test: 'LDL cholesterol', names: ['ldl cholesterol', 'ldl'], units: ['mg/dL', 'mmol/L'] },
  { test: 'HDL cholesterol', names: ['hdl cholesterol', 'hdl'], units: ['mg/dL', 'mmol/L'] },
  { test: 'Triglycerides', names: ['triglycerides', 'triglyceride'], units: ['mg/dL', 'mmol/L'] },
  { test: 'ALT (SGPT)', names: ['sgpt', 'alt', 'sgpt alt', 'alanine transaminase', 'alanine aminotransferase'], units: IU },
  { test: 'AST (SGOT)', names: ['sgot', 'ast', 'sgot ast', 'aspartate transaminase', 'aspartate aminotransferase'], units: IU },
  { test: 'Total bilirubin', names: ['total bilirubin', 'bilirubin total'], units: MG },
  { test: 'Vitamin D', names: ['vitamin d', '25 hydroxy vitamin d', '25 oh vitamin d'], units: ['ng/mL', 'nmol/L'] },
  { test: 'Vitamin B12', names: ['vitamin b12'], units: ['pg/mL', 'pmol/L'] },
  { test: 'CRP', names: ['crp', 'c reactive protein'], units: ['mg/L', 'mg/dL'] },
  { test: 'ESR', names: ['esr', 'erythrocyte sedimentation rate'], units: ['mm/1st hr', 'mm/hr', 'mm/h'] },
  { test: 'Sodium', names: ['sodium', 'serum sodium', 'na+'], units: ['mmol/L', 'mEq/L'] },
  { test: 'Potassium', names: ['potassium', 'serum potassium', 'k+'], units: ['mmol/L', 'mEq/L'] },
];
