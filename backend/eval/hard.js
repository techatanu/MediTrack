// Harder made-up documents, written by hand after the extractor, in the style of real ones:
// method lines, brand names, missing units, two-digit years, mixed languages, crowded lines.
const L = (test, value, unit, low, high) => ({ test, value, unit, low, high });
const M = (name, strength, frequency, duration) => ({ name, strength, frequency, duration });
const doc = (type, date, doctor, hospital, text, { labs = [], medicines = [] } = {}) => ({
  text: text.trim(),
  labels: { type, date, doctor, hospital, labs, medicines },
});

export const HARD = [
  doc('Lab', '2025-06-14', 'R K Gupta', 'Shanti Path Labs', `
Shanti Path Labs
Name : Mr. TEST PERSON    Age/Sex : 54 Y/M
Ref By : Dr R K Gupta
Registered On : 13/06/2025 07:50 PM
Collected On : 14/06/2025 07:58 AM
LIPID PROFILE
Cholesterol, Total 212 mg/dL Desirable < 200
Method : CHOD-PAP
Triglycerides 168 mg/dL Normal < 150
HDL Cholesterol 38 mg/dL > 40
LDL Cholesterol (Direct) 140.4 mg/dL < 100
VLDL 33.6 mg/dL < 30`, { labs: [L('Total cholesterol', 212, 'mg/dL', null, 200), L('Triglycerides', 168, 'mg/dL', null, 150), L('HDL cholesterol', 38, 'mg/dL', 40, null), L('LDL cholesterol', 140.4, 'mg/dL', null, 100)] }),
  doc('Lab', '2024-11-02', 'Neha Joshi', 'Aarogya Diagnostics', `
AAROGYA DIAGNOSTICS
Aarogya Diagnostics Pvt Ltd
Patient: Test Person  DOB: 04/02/1980
Referred by Dr. Neha Joshi   Report Date: 02-Nov-2024
COMPLETE BLOOD COUNT
Haemoglobin (Hb) 11.2 gm/dL 12.0 - 15.0 Low
Total Leucocyte Count 9,800 /cumm 4,000 - 11,000
Platelet Count 2.45 lakhs/cumm 1.5 - 4.5
ESR (Westergren) 28 mm/hr 0 - 20 High`, { labs: [L('Haemoglobin', 11.2, 'gm/dL', 12, 15), L('White blood cells', 9800, '/cumm', 4000, 11000), L('Platelets', 2.45, 'lakhs/cumm', 1.5, 4.5), L('ESR', 28, 'mm/hr', null, 20)] }),
  doc('Lab', '2026-01-09', null, 'Metro Hospital', `
Metro Hospital
THYROID PROFILE
Sample Date 09/01/26
T3, Total 1.1 ng/mL 0.8-2.0
T4, Total 7.9 µg/dL 5.1-14.1
TSH 3rd Generation 6.84 uIU/ml 0.27-4.20
Note: TSH levels are subject to circadian variation, between 2-4 am.`, { labs: [L('TSH', 6.84, 'µIU/mL', 0.27, 4.2)] }),
  doc('Lab', '2025-03-21', 'P. Nair', 'Lifeline Laboratory', `
Lifeline Laboratory
Dr. P. Nair
Reported: 21 March 2025
Glycosylated Hemoglobin HbA1c
Result 7.8 %
Non diabetic 4.0 - 5.6, Prediabetes 5.7 - 6.4, Diabetes >= 6.5
Estimated Average Glucose 177 mg/dL`, { labs: [L('HbA1c', 7.8, '%', 4, 5.6)] }),
  doc('Lab', '2024-08-30', 'Sunita Rao', 'Care Diagnostics', `
Care Diagnostics
Ref: Dr. Sunita Rao | Date: 30.08.2024
KIDNEY FUNCTION TEST
Blood Urea: 42 mg/dl (15-40)   S. Creatinine: 1.4 mg/dl (0.7-1.3)
Uric Acid: 7.9 mg/dl (3.5-7.2)
Na+: 138 mmol/L   K+: 4.4 mmol/L`, { labs: [L('Urea', 42, 'mg/dL', 15, 40), L('Creatinine', 1.4, 'mg/dL', 0.7, 1.3), L('Uric acid', 7.9, 'mg/dL', 3.5, 7.2), L('Sodium', 138, 'mmol/L', null, null), L('Potassium', 4.4, 'mmol/L', null, null)] }),
  doc('Lab', '2025-09-12', 'Imran Sheikh', 'Noor Clinic', `
Noor Clinic
LIVER FUNCTION TEST
Test Person, 47 / F        12-Sep-25
Dr. Imran Sheikh
Bilirubin Total 0.9 mg/dL 0.2-1.2
S.G.O.T. (AST) 54 U/L 5-40
S.G.P.T. (ALT) 71 U/L 5-45
Alkaline Phosphatase 98 U/L 40-130`, { labs: [L('Total bilirubin', 0.9, 'mg/dL', 0.2, 1.2), L('AST (SGOT)', 54, 'U/L', 5, 40), L('ALT (SGPT)', 71, 'U/L', 5, 45)] }),
  doc('Prescription', '2025-07-03', 'A. Banerjee', 'Lake Town Clinic', `
Lake Town Clinic
Dr. A. Banerjee MBBS DNB (Medicine)
03/07/25
c/o fever x 3 days, body ache
Rx
1) Tab Dolo 650 1-1-1 x 3 days
2) Cap Pan-D 1-0-0 before food x 5 days
3) Tab Azee 500mg OD x 3 days
4) ORS 1 sachet in 1 litre water
Adv: CBC, Dengue NS1`, { medicines: [M('Dolo', '650', '1-1-1', '3 days'), M('Pan-D', null, '1-0-0', '5 days'), M('Azee', '500 mg', 'OD', '3 days')] }),
  doc('Prescription', '2024-12-18', 'Kavita Menon', 'Heart Care Hospital', `
Heart Care Hospital
Dr Kavita Menon, DM Cardiology
Date - 18/12/2024
BP 150/90  Pulse 78/min
T. Ecosprin 75 mg 0-1-0 - continue
T. Telma 40 mg 1-0-0 - 30 days
T. Glycomet GP 1 mg 1-0-1 before meals - 30 days
T. Rosuvastatin 10 mg HS - 30 days
Salt restricted diet. Review after 1 month with lipid profile.`, { medicines: [M('Ecosprin', '75 mg', '0-1-0', null), M('Telma', '40 mg', '1-0-0', '30 days'), M('Glycomet GP', '1 mg', '1-0-1', '30 days'), M('Rosuvastatin', '10 mg', 'HS', '30 days')] }),
  doc('Prescription', '2026-02-11', 'Pooja Desai', 'Little Steps Child Clinic', `
Little Steps Child Clinic
Dr. Pooja Desai (Paediatrics)
Date: 11 Feb 2026   Wt: 14.2 kg
Syp. Calpol 250mg/5ml  5 ml thrice daily for 3 days
Syp. Ascoril LS 2.5 ml twice a day for 5 days
Nasivion-P nasal drops 2 drops each nostril SOS`, { medicines: [M('Calpol', '250mg/5ml', 'thrice daily', '3 days'), M('Ascoril LS', null, 'twice a day', '5 days'), M('Nasivion-P', null, 'SOS', null)] }),
  doc('Prescription', '2025-05-05', 'राजेश शर्मा', 'Sharma Clinic', `
Sharma Clinic
डॉ. राजेश शर्मा
दिनांक: 05/05/2025
Tab Cetirizine 10 mg रात को 1 गोली x 5 दिन
Tab Montelukast 10 mg OD x 10 days
गुनगुना पानी पिएं`, { medicines: [M('Cetirizine', '10 mg', null, '5 days'), M('Montelukast', '10 mg', 'OD', '10 days')] }),
  doc('Imaging', '2025-10-27', 'V. Subramanian', 'Scan World Diagnostics', `
Scan World Diagnostics
USG ABDOMEN AND PELVIS
Date of Scan : 27/10/2025     Ref : Dr. V. Subramanian
Liver: Enlarged, 16.2 cm, grade II fatty change.
Gall bladder: A 6 mm calculus is seen. CBD 4 mm.
Right kidney 10.1 x 4.2 cm.
IMPRESSION: Hepatomegaly with fatty liver. Cholelithiasis.`),
  doc('Discharge', '2024-04-19', 'Leela Thomas', 'St. Mary Hospital', `
St. Mary Hospital
DISCHARGE CARD
DOA: 15/04/2024   DOD: 19/04/2024
Treating doctor: Dr. Leela Thomas
Final diagnosis: Dengue fever with thrombocytopenia
Investigations: Hb 12.1 g/dL, Platelets 38,000 on admission, 1,12,000 on discharge
Tab Paracetamol 650 mg SOS
Cap Becosules 0-1-0 x 15 days
Follow up on 26/04/2024`, { medicines: [M('Paracetamol', '650 mg', 'SOS', null), M('Becosules', null, '0-1-0', '15 days')] }),
  doc('Bill', '2025-08-08', null, 'Wellness Pharmacy', `
Wellness Pharmacy
GST INVOICE No. 5521   Date: 08/08/2025
Dolo 650 mg Tab 15s  1  30.50
Crocin Syrup 60 ml  1  45.00
Net Amount 75.50`),
  doc('Consultation', '2025-01-30', 'Harish Patel', 'Vision Eye Hospital', `
Vision Eye Hospital
OPD CONSULTATION NOTE
30/01/2025
Dr. Harish Patel
Patient complains of blurred vision since 2 months. Advised refraction and dilated fundus exam.
Plan: review in 6 weeks.`),
];
