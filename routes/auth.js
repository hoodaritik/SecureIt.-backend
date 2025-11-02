const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const logController = require('../controllers/logController');
const auth = require('../middleware/auth');

// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public
router.post('/register', authController.register);

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login', authController.login);

// @route   POST /api/auth/logout
// @desc    Logout user
// @access  Private
router.post('/logout', authController.logout);

// @route   GET /api/auth/me
// @desc    Get current user
// @access  Private
router.get('/me', auth, authController.getMe);
// @route   GET /api/auth/logs
// @desc    Get recent login logs
// @access  Private
router.get('/logs', auth, logController.getUserLoginLogs);

// @route   PUT /api/auth/update-profile
// @desc    Update user profile
// @access  Private
router.put('/update-profile', auth, authController.updateProfile);

// @route   POST /api/auth/forgot-password
// @desc    Request password reset
// @access  Public
router.post('/forgot-password', authController.forgotPassword);

// @route   POST /api/auth/verify-reset-otp
// @desc    Verify password reset OTP
// @access  Public
router.post('/verify-reset-otp', authController.verifyResetOTP);

// @route   POST /api/auth/reset-password
// @desc    Reset password after OTP verification
// @access  Public
router.post('/reset-password', authController.resetPassword);

// @route   POST /api/auth/reset-master-password
// @desc    Reset master password (requires current master password)
// @access  Private
router.post('/reset-master-password', auth, authController.resetMasterPassword);

// @route   POST /api/auth/security-questions
// @desc    Set security questions
// @access  Private
router.post('/security-questions', auth, authController.setSecurityQuestions);

// 2FA Routes
router.post('/2fa/generate', auth, authController.generate2FA);
router.post('/2fa/verify-enable', auth, authController.verifyEnable2FA);
router.post('/2fa/disable', auth, authController.disable2FA);
router.post('/2fa/verify', authController.verify2FA); // Public route for login verification
router.post('/2fa/email-otp', authController.requestEmailOTP); // Public route for email OTP fallback
router.post('/2fa/regenerate-backup-codes', auth, authController.regenerateBackupCodes);
router.get('/2fa/status', auth, authController.get2FAStatus);

module.exports = router;
