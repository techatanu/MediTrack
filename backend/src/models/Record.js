import mongoose from 'mongoose';
import { RECORD_TYPES } from '../constants/records.js';

// What the user confirmed from the documents. Only these feed charts and summaries.
const labSchema = new mongoose.Schema(
  {
    test: { type: String, required: true }, // the common name, so results from different labs line up
    value: { type: Number, required: true },
    unit: String,
    low: Number, // the normal range printed on that report
    high: Number,
    page: Number,
  },
  { _id: false }
);
const medicineSchema = new mongoose.Schema(
  { name: { type: String, required: true }, strength: String, frequency: String, duration: String, page: Number },
  { _id: false }
);

// One visit or document of one person. Its pages and attachments are Files.
const recordSchema = new mongoose.Schema({
  // The account. Also on the profile, but kept here so every query can filter by owner.
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  profile: { type: mongoose.Schema.Types.ObjectId, ref: 'Profile', required: true },
  title: { type: String, required: true },
  description: String,
  category: { type: String, enum: RECORD_TYPES, required: true },
  reportDate: { type: Date, required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor' },
  tags: { type: [String], default: undefined },
  followUpDate: Date,
  reminderSentFor: Date, // the follow-up date we last sent a reminder for
  labs: { type: [labSchema], default: undefined },
  medicines: { type: [medicineSchema], default: undefined },
  // What was read from the files and waits for the user to check; see jobs/readRecord.js.
  reading: {
    type: new mongoose.Schema(
      { status: { type: String, enum: ['needs-review', 'reviewed'] }, found: mongoose.Schema.Types.Mixed },
      { _id: false }
    ),
    default: undefined,
  },
  createdAt: { type: Date, default: Date.now },
});

// One per list query in the API: owner first, then the filter, then the sort order.
// tests/indexes.test.js checks that the real requests use them.
recordSchema.index({ user: 1, createdAt: -1, _id: -1 });
recordSchema.index({ user: 1, reportDate: -1, _id: -1 });
recordSchema.index({ user: 1, category: 1, createdAt: -1, _id: -1 });
recordSchema.index({ user: 1, profile: 1, createdAt: -1, _id: -1 });
recordSchema.index({ user: 1, profile: 1, reportDate: -1, _id: -1 });
recordSchema.index({ user: 1, doctor: 1 });

recordSchema.index({ followUpDate: 1 }, { sparse: true });

export default mongoose.model('Record', recordSchema);
