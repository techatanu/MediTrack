import mongoose from 'mongoose';

const KEEP_DAYS = 400; // at least a year

export const AUDIT_ACTIONS = [
  'login', 'record.view', 'record.create', 'record.update', 'record.delete', 'file.open',
  'profile.delete', 'summary.view', 'share.create', 'share.revoke', 'share.open', 'share.file', 'export',
];

// Who did what to a user's data. Holds ids only: never titles, file names or plain IPs.
const auditEventSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // whose data
  via: { type: String, enum: ['owner', 'share'], required: true },
  action: { type: String, enum: AUDIT_ACTIONS, required: true },
  record: mongoose.Schema.Types.ObjectId,
  share: mongoose.Schema.Types.ObjectId,
  userAgent: String,
  ipHash: String,
  at: { type: Date, default: Date.now },
});

auditEventSchema.index({ user: 1, at: -1, _id: -1 });
auditEventSchema.index({ at: 1 }, { expireAfterSeconds: KEEP_DAYS * 24 * 60 * 60 });

// Append-only. Entries go away only with the whole account, or when they expire.
const refuse = () => {
  throw new Error('Audit events cannot be changed');
};
auditEventSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace'], refuse);
auditEventSchema.pre('save', function () {
  if (!this.isNew) refuse();
});

export default mongoose.model('AuditEvent', auditEventSchema);
