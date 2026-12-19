# How well are documents read?

MediTrack reads lab values and medicines out of a PDF's text with plain rules (`backend/src/services/extract`). No AI is used, and nothing is sent to another company. Whatever it finds is a suggestion: nothing is used until the user has checked it.

Run `npm run eval` in `backend` to get these numbers, or `npm run eval -- --save` to update this page. CI fails if they drop.

## Read this before quoting a number

- **These documents are made up, and the same author wrote them and the rules.** Real reports vary far more, so expect worse results on them.
- The generated set is easy, and its perfect score mostly shows that the basics work.
- The harder set was written after the rules. Its **first score is the only fair one**, because the rules were then improved by looking at its mistakes.
- Only text is tested. **Photos and scans are not read at all yet**, and neither is handwriting. That needs OCR.

## First score on the harder documents, before any fixes

Documents: 14. Document type accuracy: 0.786

| Field | Precision | Recall | F1 | Right | Wrong | Missed |
| --- | --- | --- | --- | --- | --- | --- |
| date | 0.909 | 0.714 | 0.800 | 10 | 1 | 4 |
| doctor | 0.909 | 0.833 | 0.870 | 10 | 1 | 2 |
| hospital | 1.000 | 0.929 | 0.963 | 13 | 0 | 1 |
| lab value + unit | 0.846 | 0.611 | 0.710 | 11 | 2 | 7 |
| lab reference range | 0.923 | 0.667 | 0.774 | 12 | 1 | 6 |
| medicine name + strength | 0.800 | 0.286 | 0.421 | 4 | 1 | 10 |
| medicine frequency | 0.800 | 0.286 | 0.421 | 4 | 1 | 10 |
| medicine duration | 0.600 | 0.214 | 0.316 | 3 | 2 | 11 |

The two worst mistakes read a number in a test's name as its result ("TSH 3rd Generation" became 3). Both have tests now.

## Current scores

<!-- results -->

### Hand-written, harder documents

Documents: 14. Document type accuracy: 1.000

| Field | Precision | Recall | F1 | Right | Wrong | Missed |
| --- | --- | --- | --- | --- | --- | --- |
| date | 0.929 | 0.929 | 0.929 | 13 | 1 | 1 |
| doctor | 1.000 | 0.917 | 0.957 | 11 | 0 | 1 |
| hospital | 1.000 | 0.929 | 0.963 | 13 | 0 | 1 |
| lab value + unit | 1.000 | 1.000 | 1.000 | 18 | 0 | 0 |
| lab reference range | 1.000 | 1.000 | 1.000 | 18 | 0 | 0 |
| medicine name + strength | 0.923 | 0.857 | 0.889 | 12 | 1 | 2 |
| medicine frequency | 0.923 | 0.857 | 0.889 | 12 | 1 | 2 |
| medicine duration | 0.846 | 0.786 | 0.815 | 11 | 2 | 3 |

Document types, actual then guessed:

- Lab: Lab 6
- Prescription: Prescription 4
- Imaging: Imaging 1
- Discharge: Discharge 1
- Bill: Bill 1
- Consultation: Consultation 1

### Generated, clean documents

Documents: 60. Document type accuracy: 1.000

| Field | Precision | Recall | F1 | Right | Wrong | Missed |
| --- | --- | --- | --- | --- | --- | --- |
| date | 1.000 | 1.000 | 1.000 | 60 | 0 | 0 |
| doctor | 1.000 | 1.000 | 1.000 | 56 | 0 | 0 |
| hospital | 1.000 | 1.000 | 1.000 | 60 | 0 | 0 |
| lab value + unit | 1.000 | 1.000 | 1.000 | 96 | 0 | 0 |
| lab reference range | 1.000 | 1.000 | 1.000 | 96 | 0 | 0 |
| medicine name + strength | 1.000 | 1.000 | 1.000 | 45 | 0 | 0 |
| medicine frequency | 1.000 | 1.000 | 1.000 | 45 | 0 | 0 |
| medicine duration | 1.000 | 1.000 | 1.000 | 45 | 0 | 0 |

Document types, actual then guessed:

- Lab: Lab 28
- Prescription: Prescription 18
- Imaging: Imaging 6
- Discharge: Discharge 4
- Bill: Bill 2
- Vaccination: Vaccination 2

<!-- /results -->

## Still to do

- [ ] 50 to 100 documents that are real (with written permission) or made by other people, labelled by hand
- [ ] Compare OCR options on photos: printed and handwritten separately
- [ ] Compare these rules with an AI model on the same documents
- [ ] 100 questions for search and chat, including 20 with no answer and 20 asking for unsafe advice
