import mongoose from 'mongoose';

// A person whose records are kept in an account: the account holder or a family member.
const profileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // the account
  relationship: {
    type: String,
    enum: ['self', 'parent', 'spouse', 'child', 'sibling', 'other'],
    required: true,
  },
  // For 'self' the name and health details are on User, so they aren't kept in two places.
  name: {
    type: String,
    required() {
      return this.relationship !== 'self';
    },
  },
  dateOfBirth: Date,
  gender: { type: String, enum: ['Male', 'Female', 'Other'] },
  bloodGroup: String,
  createdAt: { type: Date, default: Date.now },
});

// Also the index for listing an account's profiles.
profileSchema.index({ user: 1, relationship: 1 });
profileSchema.index(
  { user: 1 },
  { name: 'one_self_per_user', unique: true, partialFilterExpression: { relationship: 'self' } }
);

export default mongoose.model('Profile', profileSchema);
