const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: [true, 'Username is required'],
    unique: true,
    trim: true,
    minlength: [3, 'Username must be at least 3 characters long'],
    maxlength: [30, 'Username cannot exceed 30 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters long']
  },
  masterPassword: {
    type: String,
    required: true
  },
  salt: {
    type: String,
    required: true
  },
  passwordResetToken: String,
  passwordResetExpires: Date,
  securityQuestions: [{
    question: {
      type: String,
      trim: true
    },
    answer: {
      type: String,
      trim: true
    }
  }],
  // 2FA fields
  twoFactorEnabled: {
    type: Boolean,
    default: false
  },
  twoFactorSecret: {
    type: String,
    select: false
  },
  twoFactorBackupCodes: [{
    code: {
      type: String,
      required: true
    },
    used: {
      type: Boolean,
      default: false
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  twoFactorLastUsed: Date,
  twoFactorSetupDate: Date,
  // Email OTP fallback fields
  emailOTPCode: String,
  emailOTPExpires: Date,
  // Password reset OTP fields
  passwordResetOTP: String,
  passwordResetOTPExpires: Date,
  theme: {
    type: String,
    enum: ['light', 'dark'],
    default: 'light'
  },
  language: {
    type: String,
    enum: ['en', 'hi', 'de', 'es', 'fr'],
    default: 'en'
  }
}, {
  timestamps: true
});

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();

  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Generate password reset token
userSchema.methods.createPasswordResetToken = function () {
  const resetToken = crypto.randomBytes(32).toString('hex');

  this.passwordResetToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');

  this.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes

  return resetToken;
};

// Generate 2FA backup codes
userSchema.methods.generateBackupCodes = function (count = 8) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    codes.push({
      code,
      used: false,
      createdAt: new Date()
    });
  }
  this.twoFactorBackupCodes = codes;
  return codes;
};

// Verify 2FA backup code
userSchema.methods.verifyBackupCode = function (code) {
  const backupCode = this.twoFactorBackupCodes.find(bc =>
    bc.code === code && !bc.used
  );

  if (backupCode) {
    backupCode.used = true;
    return true;
  }
  return false;
};

// Get unused backup codes
userSchema.methods.getUnusedBackupCodes = function () {
  return this.twoFactorBackupCodes.filter(bc => !bc.used);
};

// Remove sensitive data from JSON output
userSchema.methods.toJSON = function () {
  const userObject = this.toObject();
  delete userObject.password;
  delete userObject.masterPassword;
  delete userObject.salt;
  delete userObject.twoFactorSecret;
  delete userObject.securityQuestions;
  delete userObject.twoFactorBackupCodes;
  return userObject;
};

module.exports = mongoose.model('User', userSchema);
