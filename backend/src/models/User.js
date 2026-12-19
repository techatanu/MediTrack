import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { PRIVACY_VERSION } from '../constants/privacy.js';

const userSchema = new mongoose.Schema({
    firstName: {
        type: String,
        required: true
    },
    lastName: {
        type: String
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    emailVerified: {
        type: Boolean,
        default: false
    },
    password: {
        type: String,
        required: true,
        select: false // only loaded explicitly via .select('+password')
    },
    privacyVersion: String, // of the privacy notice they last agreed to; see models/Consent.js
    // Embedded in every JWT; bumping it (e.g. on password change) invalidates existing tokens.
    tokenVersion: {
        type: Number,
        default: 0
    },
    // Two-step login. `twoFactor` exists from setup, but only counts once this is true.
    twoFactorEnabled: {
        type: Boolean,
        default: false
    },
    twoFactor: {
        type: new mongoose.Schema({
            secret: String, // encrypted
            lastTimeStep: Number, // newest code used, so no code works twice
            recoveryHashes: { type: [String], default: undefined }
        }, { _id: false }),
        select: false
    },

    remindersOff: Boolean, // follow-up emails

    dateOfBirth: {
        type: Date,
        required: false
    },
    gender: {
        type: String,
        enum: ['Male', 'Female', 'Other'],
        required: false
    },
    bloodGroup: {
        type: String,
        required: false
    },
    height: {
        type: Number, // in cm
        required: false
    },
    weight: {
        type: Number, // in kg
        required: false
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});


userSchema.methods.matchPassword = async function (enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.toProfile = function () {
    return {
        id: this._id,
        email: this.email,
        emailVerified: this.emailVerified,
        needsConsent: this.privacyVersion !== PRIVACY_VERSION,
        firstName: this.firstName,
        lastName: this.lastName,
        dateOfBirth: this.dateOfBirth,
        gender: this.gender,
        bloodGroup: this.bloodGroup,
        height: this.height,
        weight: this.weight,
        remindersEnabled: !this.remindersOff,
        twoFactorEnabled: this.twoFactorEnabled,
        createdAt: this.createdAt
    };
};


userSchema.pre('save', async function () {
    if (!this.isModified('password')) {
        return;
    }
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
});

const User = mongoose.model('User', userSchema);

export default User;
