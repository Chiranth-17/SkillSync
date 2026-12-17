const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const BIETVerification = require('../models/BIETVerification');
const { sendBIETVerificationOTP } = require('../services/emailService');
const { validateEmailStrict } = require('../utils/emailValidation');
const { parseBIETUSN } = require('../utils/bietUsn');

const OTP_COOLDOWN_MS = 30 * 1000; // 30 seconds between OTP requests
const MAX_OTP_ATTEMPTS = 5;

/**
 * Start BIET USN verification process.
 * Validates BIET Davangere VTU USN and ensures the user's logged-in email
 * is a valid, deliverable, non-disposable email address, then sends a 6-digit OTP
 * exclusively to that logged-in email.
 *
 * @route POST /api/biet-verification/start
 * @access Protected
 */
exports.startVerification = async (req, res, next) => {
  try {
    if (process.env.BIET_VERIFICATION_ENABLED === 'false') {
      return res.status(503).json({
        success: false,
        message: 'BIET verification is currently disabled.'
      });
    }

    const userId = req.user.id;
    const { usn, email } = req.body;

    // 1. Validate BIET USN format and parse branch/year
    const parsedUsn = parseBIETUSN(usn);
    if (!parsedUsn.valid) {
      return res.status(400).json({
        success: false,
        message: parsedUsn.error
      });
    }

    // 2. Load logged-in user and lock OTP delivery to their logged-in email ONLY
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const accountEmail = (user.email || '').toLowerCase().trim();
    if (!accountEmail) {
      return res.status(400).json({
        success: false,
        message: 'No email found on your account. Please log in with a valid email address.'
      });
    }

    if (email !== undefined && (typeof email !== 'string' || email.toLowerCase().trim() !== accountEmail)) {
      return res.status(403).json({
        success: false,
        message: `Verification code can only be sent to your logged-in email (${accountEmail}).`
      });
    }

    // 3. Validate that the logged-in email is valid, non-disposable, and has deliverable MX records
    const emailValidation = await validateEmailStrict(accountEmail, { requireDeliverableMx: true });
    if (!emailValidation.isValid) {
      return res.status(400).json({
        success: false,
        message: `Valid email required: ${emailValidation.error}`
      });
    }

    // 4. Uniqueness Checks (prevent duplicate verified USNs or emails across accounts)
    const existingUsnVerification = await BIETVerification.findOne({
      usn: parsedUsn.usn,
      status: 'verified',
      userId: { $ne: userId }
    });
    const existingUsnUser = await User.findOne({
      'bietProfile.usn': parsedUsn.usn,
      isVerified: true,
      _id: { $ne: userId }
    });

    if (existingUsnVerification || existingUsnUser) {
      return res.status(409).json({
        success: false,
        message: `USN ${parsedUsn.usn} is already verified by another account.`
      });
    }

    const existingEmailVerification = await BIETVerification.findOne({
      email: accountEmail,
      status: 'verified',
      userId: { $ne: userId }
    });
    if (existingEmailVerification) {
      return res.status(409).json({
        success: false,
        message: 'This email address is already verified for another BIET account.'
      });
    }

    // 5. Rate-limit / Resend Cooldown
    const existing = await BIETVerification.findOne({ userId });
    if (existing && existing.otpSentAt && existing.status === 'pending') {
      const elapsedMs = Date.now() - new Date(existing.otpSentAt).getTime();
      if (elapsedMs < OTP_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((OTP_COOLDOWN_MS - elapsedMs) / 1000);
        return res.status(429).json({
          success: false,
          message: `Please wait ${retryAfterSeconds}s before requesting another code.`,
          retryAfterSeconds
        });
      }
    }

    // 6. Generate cryptographically secure 6-digit OTP & hash it
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);
    const configuredExpiry = Number(process.env.BIET_OTP_EXPIRY_MINUTES || '10');
    const expiryMinutes = Number.isFinite(configuredExpiry) && configuredExpiry > 0
      ? configuredExpiry : 10;
    const otpExpiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);
    const otpSentAt = new Date();

    // 7. Send OTP email to logged-in valid email
    const emailResult = await sendBIETVerificationOTP({
      userName: user.name,
      email: accountEmail,
      usn: parsedUsn.usn,
      branch: parsedUsn.branch,
      otp,
      expiryMinutes
    });

    if (!emailResult.success || emailResult.skipped) {
      console.error('Failed to send BIET verification OTP email:', emailResult.error);
      return res.status(500).json({
        success: false,
        message: 'Failed to send verification code to your email. Please check email settings or try again later.'
      });
    }

    // 8. Save pending verification record after email succeeds
    await BIETVerification.findOneAndUpdate(
      { userId },
      {
        userId,
        usn: parsedUsn.usn,
        email: accountEmail,
        otp: otpHash,
        otpExpiresAt,
        otpSentAt,
        otpAttempts: 0,
        emailVerified: false,
        status: 'pending'
      },
      { upsert: true, new: true }
    );

    res.status(200).json({
      success: true,
      message: `Verification code sent to ${accountEmail}`,
      status: 'pending',
      usn: parsedUsn.usn,
      email: accountEmail,
      detectedProfile: {
        branch: parsedUsn.branch,
        year: parsedUsn.year
      },
      emailVerified: false
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Verify OTP for BIET USN + logged-in email verification.
 *
 * @route POST /api/biet-verification/verify-otp
 * @access Protected
 */
exports.verifyOTP = async (req, res, next) => {
  try {
    if (process.env.BIET_VERIFICATION_ENABLED === 'false') {
      return res.status(503).json({ success: false, message: 'BIET verification is currently disabled.' });
    }
    const userId = req.user.id;
    const { otp } = req.body;

    if (!otp || !/^\d{6}$/.test(String(otp).trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid 6-digit verification code'
      });
    }

    const verification = await BIETVerification.findOne({ userId });
    if (!verification || !verification.otp) {
      return res.status(404).json({
        success: false,
        message: 'No pending verification found. Please request a verification code first.'
      });
    }

    if ((verification.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      verification.otp = undefined;
      verification.otpExpiresAt = undefined;
      await verification.save();
      return res.status(429).json({
        success: false,
        message: 'Too many failed attempts. Please request a new verification code.'
      });
    }

    if (!verification.otpExpiresAt || new Date() > verification.otpExpiresAt) {
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new one.'
      });
    }

    const isOtpValid = await bcrypt.compare(String(otp).trim(), verification.otp);
    if (!isOtpValid) {
      verification.otpAttempts = (verification.otpAttempts || 0) + 1;
      await verification.save();
      return res.status(400).json({
        success: false,
        message: 'Invalid verification code'
      });
    }

    // Re-verify user exists, email still matches logged-in account, and email is deliverable
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const accountEmail = (user.email || '').toLowerCase().trim();
    if (accountEmail !== verification.email.toLowerCase().trim()) {
      return res.status(403).json({
        success: false,
        message: 'Logged-in account email does not match verification request.'
      });
    }

    const emailValidation = await validateEmailStrict(accountEmail, { requireDeliverableMx: true });
    if (!emailValidation.isValid) {
      return res.status(400).json({
        success: false,
        message: `Valid email required: ${emailValidation.error}`
      });
    }

    // Re-check USN uniqueness to prevent race conditions
    const existingUsnVerification = await BIETVerification.findOne({
      usn: verification.usn,
      status: 'verified',
      userId: { $ne: userId }
    });
    if (existingUsnVerification) {
      return res.status(409).json({
        success: false,
        message: `USN ${verification.usn} is already verified by another account.`
      });
    }

    const parsedUsn = parseBIETUSN(verification.usn);
    if (!parsedUsn.valid) {
      return res.status(400).json({ success: false, message: parsedUsn.error });
    }
    const verifiedAt = new Date();
    const expiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);

    verification.emailVerified = true;
    verification.status = 'verified';
    verification.verifiedAt = verifiedAt;
    verification.expiresAt = expiresAt;
    verification.otp = undefined;
    verification.otpExpiresAt = undefined;
    verification.otpSentAt = undefined;
    verification.otpAttempts = 0;
    await verification.save();

    user.isVerified = true;
    user.collegeEmail = verification.email;
    user.collegeId = verification.usn;
    user.bietProfile = {
      usn: verification.usn,
      branch: (parsedUsn.valid && parsedUsn.branch) || user.bietProfile?.branch || '',
      year: (parsedUsn.valid && parsedUsn.year) || user.bietProfile?.year || 1,
      verifiedAt,
      expiresAt
    };
    await user.save();

    res.status(200).json({
      success: true,
      emailVerified: true,
      status: 'verified',
      usn: verification.usn,
      email: verification.email,
      bietProfile: user.bietProfile,
      verifiedAt: verification.verifiedAt,
      expiresAt: verification.expiresAt,
      message: 'BIET USN verification successful! You are now verified.'
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Update BIET Profile Details (Branch & Year)
 * Only allowed for BIET verified users.
 *
 * @route PATCH /api/biet-verification/biet-profile
 * @access Protected
 */
exports.updateBIETProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { branch, year } = req.body;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const verification = await BIETVerification.findOne({ userId });
    if (!user.isVerified || !verification || verification.status !== 'verified' ||
      (verification.expiresAt && new Date() >= new Date(verification.expiresAt))) {
      return res.status(403).json({ message: 'Only BIET verified users can update academic details.' });
    }

    user.bietProfile = user.bietProfile || {};
    if (!user.bietProfile.usn && verification.usn) {
      user.bietProfile.usn = verification.usn;
    }

    if (branch && typeof branch === 'string') {
      user.bietProfile.branch = branch.trim();
    }
    if (year !== undefined && year !== null && year !== '') {
      const parsedYear = parseInt(year, 10);
      if (!isNaN(parsedYear) && parsedYear >= 1 && parsedYear <= 5) {
        user.bietProfile.year = parsedYear;
      }
    }

    await user.save();

    res.json({
      success: true,
      bietProfile: user.bietProfile
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get current BIET verification status for the authenticated user.
 *
 * @route GET /api/biet-verification/status
 * @access Protected
 */
exports.getStatus = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const [verification, user] = await Promise.all([
      BIETVerification.findOne({ userId }),
      User.findById(userId).select('email isVerified bietProfile')
    ]);

    const accountEmail = user?.email || '';

    if (!verification) {
      return res.status(200).json({
        bietVerified: false,
        status: 'none',
        accountEmail
      });
    }

    const isExpired = verification.status === 'verified' &&
      verification.expiresAt &&
      new Date() > new Date(verification.expiresAt);

    const response = {
      bietVerified: verification.status === 'verified' && !isExpired,
      status: verification.status,
      isExpired,
      emailVerified: verification.emailVerified,
      accountEmail
    };

    if (verification.status === 'verified') {
      response.usn = verification.usn;
      response.email = verification.email;
      response.verifiedAt = verification.verifiedAt;
      response.expiresAt = verification.expiresAt;
      if (user && user.bietProfile) {
        response.bietProfile = user.bietProfile;
      }
    } else if (verification.status === 'pending') {
      response.usn = verification.usn;
      response.email = verification.email;
    } else if (verification.status === 'rejected') {
      response.usn = verification.usn;
      response.notes = verification.notes;
      response.rejectedAt = verification.rejectedAt;
    }

    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
};
