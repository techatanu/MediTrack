import mongoose from 'mongoose';

// A person whose records are kept in an account: the account holder or a family member.
const profileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // the account
  relationship: {
    type: String,
    enum: ['self', 'parent', 'spouse', 'child', 'sibling', 'other'],
    required: true,
  },
  slot: { type: Number, required: true },
  // For 'self' the name, birth date, gender and blood group are on User, so they aren't kept in two places.
  name: {
    type: String,
    required() {
      return this.relationship !== 'self';
    },
  },
  dateOfBirth: Date,
  gender: { type: String, enum: ['Male', 'Female', 'Other'] },
  bloodGroup: String,
  // The rest of the health card. Filled in by the user, for emergencies.
  allergies: { type: [String], default: undefined },
  conditions: { type: [String], default: undefined },
  medicines: { type: [String], default: undefined },
  emergencyContact: { type: { name: String, phone: String }, default: undefined, _id: false },
  createdAt: { type: Date, default: Date.now },
});

// Each account has a fixed number of slots, and 'self' always takes slot 0. The unique index
// is what enforces both limits when requests arrive together.
export const MAX_PROFILES = 6;
profileSchema.index({ user: 1, slot: 1 }, { unique: true });

export default mongoose.model('Profile', profileSchema);
