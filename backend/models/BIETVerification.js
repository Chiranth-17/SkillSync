const mongoose = require('mongoose');

const BIETVerificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  usn: {
    type: String,
    required: true,
    trim: true,
    uppercase: true
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  otp: {
    type: String
  },
  otpExpiresAt: {
    type: Date
  },
  otpSentAt: {
    type: Date
  },
  otpAttempts: {
    type: Number,
    default: 0
  },
  emailVerified: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['pending', 'verified', 'rejected'],
    default: 'pending'
  },
  verifiedAt: {
    type: Date
  },
  rejectedAt: {
    type: Date
  },
  notes: {
    type: String
  },
  expiresAt: {
    type: Date
  }
}, {
  timestamps: true
});

BIETVerificationSchema.index({ userId: 1 }, { unique: true });
BIETVerificationSchema.index({ usn: 1 });
BIETVerificationSchema.index({ email: 1 });

module.exports = mongoose.model('BIETVerification', BIETVerificationSchema);
