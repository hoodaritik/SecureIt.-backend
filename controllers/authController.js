const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const useragent = require('useragent');
const axios = require('axios');
const LoginLog = require('../models/LoginLog');
const User = require('../models/User');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const UAParser = require('ua-parser-js');
const nodemailer = require('nodemailer');
// Generate JWT Token
const generateToken = (id) => {
  return jwt.sign({ user: { id } }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res) => {
  try {
    // Basic validation
    const { username, email, password, masterPassword, theme } = req.body;
    if (!username || !email || !password || !masterPassword) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    // Email validation
    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }

    // Username validation
    if (username.length < 3) {
      return res.status(400).json({ message: 'Username must be at least 3 characters long' });
    }

    // Password validation
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    // Master password validation
    if (masterPassword.length < 8) {
      return res.status(400).json({ message: 'Master password must be at least 8 characters long' });
    }

    // Check if user already exists
    const userExists = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { username }]
    });

    if (userExists) {
      return res.status(400).json({
        message: userExists.email === email.toLowerCase()
          ? 'Email already registered'
          : 'Username already taken'
      });
    }

    // Generate salt and hash master password
    const salt = crypto.randomBytes(32).toString('hex');
    const hashedMasterPassword = crypto.pbkdf2Sync(masterPassword, salt, 10000, 64, 'sha512').toString('hex');

    // Create user
    const user = await User.create({
      username,
      email: email.toLowerCase(),
      password,
      masterPassword: hashedMasterPassword,
      theme: (theme === 'dark' || theme === 'light') ? theme : 'light',
      salt
    });

    const token = generateToken(user._id);

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        theme: user.theme,
        language: user.language
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error during registration' });
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
  try {
    // Basic validation
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    // Email validation
    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }

    // Find user by email - ALWAYS fetch fresh from database to avoid race conditions
    // Use lean() and re-fetch if needed to ensure we have the latest 2FA status
    let user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Check password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // IMPORTANT: Re-fetch user to get the absolute latest 2FA status
    // This prevents race conditions where 2FA was just disabled
    // but the login check uses a stale user object
    user = await User.findById(user._id);
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const ip =
      req.headers['x-forwarded-for']?.split(',').shift() ||
      req.ip ||
      req.connection?.remoteAddress ||
      'Unknown';

    const parser = new UAParser(req.headers['user-agent']);
    const ua = parser.getResult();

    const browserInfo = `${ua.browser.name || 'Unknown'} ${ua.browser.version || ''}`;
    const deviceInfo = ua.device.model
      ? `${ua.device.vendor || ''} ${ua.device.model}`
      : ua.os.name || 'Desktop';


    // 🌍 Get geolocation with improved error handling and fallbacks
    let location = 'Unknown';
    let geoAttempts = 0;
    const maxGeoAttempts = 2;

    // Skip geo lookup for localhost/private IPs
    const isLocalhost = ip === '::1' || ip === '127.0.0.1' || ip === '::ffff:127.0.0.1' || ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.');

    if (!isLocalhost) {
      // Function to try geo lookup with timeout
      const tryGeoLookup = async (apiUrl, timeout = 5000) => {
        try {
          const response = await axios.get(apiUrl, { timeout });
          return response.data;
        } catch (error) {
          console.warn(`Geo lookup attempt failed (${apiUrl}):`, error.message);
          return null;
        }
      };

      // Try primary API (ipapi.co)
      while (location === 'Unknown' && geoAttempts < maxGeoAttempts) {
        geoAttempts++;

        try {
          if (geoAttempts === 1) {
            // Primary: ipapi.co
            const geoData = await tryGeoLookup(`https://ipapi.co/${ip}/json/`);
            if (geoData && geoData.city && geoData.country_name) {
              location = `${geoData.city}, ${geoData.country_name}`;
              break;
            }
          } else if (geoAttempts === 2) {
            // Fallback: ip-api.com (alternative free API)
            const geoData = await tryGeoLookup(`http://ip-api.com/json/${ip}`);
            if (geoData && geoData.status === 'success' && geoData.city && geoData.country) {
              location = `${geoData.city}, ${geoData.country}`;
              break;
            }
          }
        } catch (error) {
          console.warn(`Geo lookup attempt ${geoAttempts} failed:`, error.message);
        }
      }

      if (location === 'Unknown') {
        console.warn('All geo lookup attempts failed for IP:', ip);
      }
    } else {
      location = 'Local Network';
    }

    // Check if this device/IP was seen before
    const existingLog = await LoginLog.findOne({ user: user._id, ipAddress: ip, deviceInfo, browserInfo });
    const isNewDevice = !existingLog;

    // Save login log
    await LoginLog.create({
      user: user._id,
      ipAddress: ip,
      deviceInfo,
      browserInfo,
      location,
      isNewDevice
    });

    // If 2FA is enabled, return a flag to the frontend to prompt for 2FA token
    // Check the re-fetched user object for the latest 2FA status
    if (user.twoFactorEnabled === true) {
      return res.status(200).json({
        message: '2FA required',
        twoFactorRequired: true,
        email: user.email // Send email to frontend for 2FA verification step
      });
    }

    // Explicitly check if 2FA is disabled or not set
    // This ensures login proceeds normally when 2FA is disabled

    const token = generateToken(user._id);

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        theme: user.theme,
        language: user.language
      },
      isNewDevice
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error during login' });
  }
};

// @desc    Get current user
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        twoFactorEnabled: user.twoFactorEnabled,
        theme: user.theme,
        language: user.language
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Logout user
// @route   POST /api/auth/logout
// @access  Private
const logout = async (req, res) => {
  // Since we're using JWT, logout is handled on the client side
  // by removing the token from storage
  res.json({ message: 'Logout successful' });
};

// @desc    Update user profile
// @route   PUT /api/auth/update-profile
// @access  Private
const updateProfile = async (req, res) => {
  try {
    const { username, email, theme, language } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if new email or username already exists
    if (email && email !== user.email) {
      const emailExists = await User.findOne({ email: email.toLowerCase() });
      if (emailExists) {
        return res.status(400).json({ message: 'Email already in use' });
      }
      user.email = email.toLowerCase();
    }

    if (username && username !== user.username) {
      const usernameExists = await User.findOne({ username });
      if (usernameExists) {
        return res.status(400).json({ message: 'Username already taken' });
      }
      user.username = username;
    }

    // Update theme preference (light/dark only)
    if (theme && ['light', 'dark'].includes(theme)) {
      user.theme = theme;
    }

    // Update language preference
    if (language && ['en', 'hi', 'de', 'es', 'fr'].includes(language)) {
      user.language = language;
    }

    await user.save();

    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        theme: user.theme,
        language: user.language
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Helper function to send password reset OTP email
const sendPasswordResetOTP = async (user, otpCode) => {
  try {
    // Configure nodemailer transporter
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: process.env.SMTP_PORT || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });

    const appName = process.env.APP_NAME || 'SecureIt';

    // If no SMTP credentials, log OTP for development (don't send email)
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.log(`[PASSWORD RESET OTP] For ${user.email}: ${otpCode} (Expires in 5 minutes)`);
      return { success: true, sent: false };
    }

    const mailOptions = {
      from: `"${appName} Password Manager" <${process.env.SMTP_USER}>`,
      to: user.email,
      subject: `Your ${appName} Password Reset Code`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #4F46E5;">${appName} Password Reset</h2>
          <p>Hello ${user.username},</p>
          <p>You requested to reset your password. Use the verification code below to proceed:</p>
          <div style="background-color: #F3F4F6; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
            <h1 style="color: #4F46E5; font-size: 32px; letter-spacing: 8px; margin: 0;">${otpCode}</h1>
          </div>
          <p style="color: #6B7280; font-size: 14px;">This code will expire in 5 minutes.</p>
          <p style="color: #6B7280; font-size: 14px;">If you didn't request a password reset, please ignore this email or contact support.</p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    return { success: true, sent: true };
  } catch (error) {
    console.error('Error sending password reset OTP:', error);
    return { success: false, error: error.message };
  }
};

// @desc    Request password reset OTP
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Don't reveal if email exists for security
      return res.status(200).json({
        message: 'If an account exists with this email, a password reset code has been sent'
      });
    }

    // Generate 6-digit OTP
    const otpCode = crypto.randomInt(100000, 999999).toString();
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes

    // Save OTP to user
    user.passwordResetOTP = crypto.createHash('sha256').update(otpCode).digest('hex');
    user.passwordResetOTPExpires = expiresAt;
    await user.save({ validateBeforeSave: false });

    // Send email
    const emailResult = await sendPasswordResetOTP(user, otpCode);

    if (!emailResult.success) {
      return res.status(500).json({ message: 'Failed to send password reset code. Please try again later.' });
    }

    res.status(200).json({
      message: emailResult.sent 
        ? 'Password reset code sent to your email' 
        : 'Password reset code generated (check server logs for development)',
      expiresIn: '5 minutes'
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error processing password reset request' });
  }
};

// @desc    Verify password reset OTP
// @route   POST /api/auth/verify-reset-otp
// @access  Public
const verifyResetOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and OTP are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ message: 'Invalid email or OTP' });
    }

    // Check if OTP exists and is not expired
    if (!user.passwordResetOTP || !user.passwordResetOTPExpires || user.passwordResetOTPExpires < Date.now()) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    // Verify OTP
    const hashedOTP = crypto.createHash('sha256').update(otp).digest('hex');
    if (hashedOTP !== user.passwordResetOTP) {
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    // OTP is valid, return success (don't clear OTP yet - will be cleared after password reset)
    res.status(200).json({
      message: 'OTP verified successfully',
      email: user.email
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error verifying OTP' });
  }
};

// @desc    Reset password after OTP verification
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: 'Email, OTP, and new password are required' });
    }

    // Password validation
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ message: 'Invalid email or OTP' });
    }

    // Verify OTP again (double check)
    if (!user.passwordResetOTP || !user.passwordResetOTPExpires || user.passwordResetOTPExpires < Date.now()) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    const hashedOTP = crypto.createHash('sha256').update(otp).digest('hex');
    if (hashedOTP !== user.passwordResetOTP) {
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    // Update password and clear OTP
    user.password = newPassword;
    user.passwordResetOTP = undefined;
    user.passwordResetOTPExpires = undefined;

    await user.save();

    res.status(200).json({ message: 'Password reset successfully' });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error resetting password' });
  }
};

// @desc    Reset master password (requires current master password)
// @route   POST /api/auth/reset-master-password
// @access  Private
const resetMasterPassword = async (req, res) => {
  try {
    const { currentMasterPassword, newMasterPassword } = req.body;
    const userId = req.user.id;

    if (!currentMasterPassword || !newMasterPassword) {
      return res.status(400).json({ message: 'Current and new master passwords are required' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify current master password
    const currentHashed = crypto.pbkdf2Sync(
      currentMasterPassword,
      user.salt,
      10000,
      64,
      'sha512'
    ).toString('hex');

    if (currentHashed !== user.masterPassword) {
      return res.status(400).json({ message: 'Current master password is incorrect' });
    }

    // Hash new master password
    const newHashed = crypto.pbkdf2Sync(
      newMasterPassword,
      user.salt,
      10000,
      64,
      'sha512'
    ).toString('hex');

    user.masterPassword = newHashed;
    await user.save();

    res.status(200).json({ message: 'Master password updated successfully' });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error resetting master password' });
  }
};

// @desc    Set security questions
// @route   POST /api/auth/security-questions
// @access  Private
const setSecurityQuestions = async (req, res) => {
  try {
    const { questions } = req.body;
    const userId = req.user.id;

    if (!questions || !Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ message: 'Security questions are required' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.securityQuestions = questions.map(q => ({
      question: q.question.trim(),
      answer: q.answer.trim()
    }));

    await user.save();

    res.status(200).json({ message: 'Security questions set successfully' });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error setting security questions' });
  }
};

// @desc    Generate 2FA secret and QR code
// @route   POST /api/auth/2fa/generate
// @access  Private
const generate2FA = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+twoFactorSecret'); // Select secret
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.twoFactorEnabled) {
      return res.status(400).json({ message: '2FA is already enabled' });
    }

    // Generate secret
    const appName = process.env.APP_NAME || 'SecureIt';
    const secret = speakeasy.generateSecret({
      name: `${appName} (${user.email})`,
      issuer: `${appName} Password Manager`
    });

    // Generate QR code
    const qrCode = await QRCode.toDataURL(secret.otpauth_url);

    // Store temporary secret (not enabled yet)
    user.twoFactorSecret = secret.base32;
    await user.save({ validateBeforeSave: false });

    res.status(200).json({
      message: '2FA secret generated',
      secret: secret.base32, // For manual entry
      qrCode: qrCode, // QR code data URL
      otpauth_url: secret.otpauth_url
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error generating 2FA secret' });
  }
};

// @desc    Verify 2FA token and enable 2FA
// @route   POST /api/auth/2fa/verify-enable
// @access  Private
const verifyEnable2FA = async (req, res) => {
  try {
    const { token } = req.body;
    const user = await User.findById(req.user.id).select('+twoFactorSecret'); // Select secret

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (!user.twoFactorSecret) {
      return res.status(400).json({ message: '2FA not set up yet' });
    }

    if (user.twoFactorEnabled) {
      return res.status(400).json({ message: '2FA is already enabled' });
    }

    // Verify token
    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: token
    });

    if (!verified) {
      return res.status(400).json({ message: 'Invalid verification code' });
    }

    // Enable 2FA and generate backup codes
    user.twoFactorEnabled = true;
    user.twoFactorSetupDate = new Date();
    const backupCodes = user.generateBackupCodes();

    await user.save({ validateBeforeSave: false });

    res.status(200).json({
      message: '2FA enabled successfully',
      backupCodes: backupCodes.map(bc => bc.code)
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error enabling 2FA' });
  }
};

// @desc    Disable 2FA
// @route   POST /api/auth/2fa/disable
// @access  Private
const disable2FA = async (req, res) => {
  try {
    const { token } = req.body;
    const user = await User.findById(req.user.id).select('+twoFactorSecret'); // Select secret
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (!user.twoFactorEnabled) {
      return res.status(400).json({ message: '2FA is not enabled' });
    }

    // Verify OTP before disabling
    if (!token) {
      return res.status(400).json({ message: 'Verification code is required to disable 2FA' });
    }

    // Verify TOTP token
    const totpVerified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: token
    });

    // If TOTP fails, check backup codes
    let backupVerified = false;
    if (!totpVerified) {
      backupVerified = user.verifyBackupCode(token.toUpperCase());
    }

    if (!totpVerified && !backupVerified) {
      return res.status(400).json({ message: 'Invalid verification code' });
    }

    // Disable 2FA and clear secret - ATOMIC UPDATE
    // Use findByIdAndUpdate for atomic operation to prevent race conditions
    // This ensures the update happens in a single database operation
    const updatedUser = await User.findByIdAndUpdate(
      user._id,
      {
        $set: {
          twoFactorEnabled: false,
          twoFactorBackupCodes: [],
          twoFactorSetupDate: undefined
        },
        $unset: {
          twoFactorSecret: ""
        }
      },
      { 
        new: true, // Return updated document
        runValidators: false 
      }
    );

    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify the update was successful
    if (updatedUser.twoFactorEnabled !== false) {
      console.error('CRITICAL: 2FA disable failed - twoFactorEnabled is still true');
      return res.status(500).json({ message: 'Failed to disable 2FA. Please try again.' });
    }

    res.status(200).json({ 
      message: '2FA disabled successfully',
      twoFactorEnabled: false // Explicitly return status
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error disabling 2FA' });
  }
};

// @desc    Verify 2FA token during login (used after initial login with email/password)
// @route   POST /api/auth/2fa/verify
// @access  Public
const verify2FA = async (req, res) => {
  try {
    const { email, token } = req.body;

    if (!email || !token) {
      return res.status(400).json({ message: 'Email and token are required' });
    }

    // Find user - always fetch fresh from database
    let user = await User.findOne({ email: email.toLowerCase() }).select('+twoFactorSecret');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // CRITICAL: Re-fetch user to get the absolute latest 2FA status
    // This prevents race conditions where 2FA was just disabled but verify2FA is called
    user = await User.findById(user._id).select('+twoFactorSecret');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // If 2FA is not enabled, reject the 2FA verification request
    // This ensures users can't bypass 2FA by calling verify2FA when it's disabled
    if (!user.twoFactorEnabled) {
      return res.status(400).json({ 
        message: '2FA is not enabled for this user. Please log in normally.' 
      });
    }

    // Verify TOTP token
    const totpVerified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: token
    });

    // If TOTP fails, check backup codes
    let backupVerified = false;
    if (!totpVerified) {
      backupVerified = user.verifyBackupCode(token.toUpperCase());
    }

    // If TOTP and backup codes fail, check email OTP
    let emailOTPVerified = false;
    if (!totpVerified && !backupVerified) {
      if (user.emailOTPCode && user.emailOTPExpires && user.emailOTPExpires > Date.now()) {
        const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
        if (hashedToken === user.emailOTPCode) {
          emailOTPVerified = true;
          // Clear email OTP after successful use
          user.emailOTPCode = undefined;
          user.emailOTPExpires = undefined;
        }
      }
    }

    if (!totpVerified && !backupVerified && !emailOTPVerified) {
      return res.status(400).json({ message: 'Invalid verification code' });
    }

    user.twoFactorLastUsed = new Date();
    await user.save({ validateBeforeSave: false });

    res.status(200).json({
      message: '2FA verification successful',
      usedBackupCode: backupVerified,
      usedEmailOTP: emailOTPVerified,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        theme: user.theme,
        language: user.language
      },
      token: generateToken(user._id) // Generate JWT for successful 2FA login
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error verifying 2FA token' });
  }
};

// @desc    Generate new backup codes
// @route   POST /api/auth/2fa/regenerate-backup-codes
// @access  Private
const regenerateBackupCodes = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (!user.twoFactorEnabled) {
      return res.status(400).json({ message: '2FA is not enabled' });
    }

    const backupCodes = user.generateBackupCodes();
    await user.save({ validateBeforeSave: false });

    res.status(200).json({
      message: 'Backup codes regenerated',
      backupCodes: backupCodes.map(bc => bc.code)
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error regenerating backup codes' });
  }
};

// @desc    Get 2FA status
// @route   GET /api/auth/2fa/status
// @access  Private
const get2FAStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const unusedBackupCodes = user.getUnusedBackupCodes().length;

    res.status(200).json({
      twoFactorEnabled: user.twoFactorEnabled,
      setupDate: user.twoFactorSetupDate,
      unusedBackupCodes: unusedBackupCodes,
      lastUsed: user.twoFactorLastUsed
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error getting 2FA status' });
  }
};

// Helper function to send email OTP
const sendEmailOTP = async (user, otpCode) => {
  try {
    // Configure nodemailer transporter
    // For production, use environment variables for SMTP credentials
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: process.env.SMTP_PORT || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });

    // If no SMTP credentials, log OTP for development (don't send email)
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.log(`[EMAIL OTP] For ${user.email}: ${otpCode} (Expires in 10 minutes)`);
      return { success: true, sent: false };
    }

    const appName = process.env.APP_NAME || 'SecureIt';
    const mailOptions = {
      from: `"${appName} Password Manager" <${process.env.SMTP_USER}>`,
      to: user.email,
      subject: `Your ${appName} Two-Factor Authentication Code`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #4F46E5;">${appName} Two-Factor Authentication</h2>
          <p>Hello ${user.username},</p>
          <p>Your verification code for ${appName} login is:</p>
          <div style="background-color: #F3F4F6; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
            <h1 style="color: #4F46E5; font-size: 32px; letter-spacing: 8px; margin: 0;">${otpCode}</h1>
          </div>
          <p style="color: #6B7280; font-size: 14px;">This code will expire in 10 minutes.</p>
          <p style="color: #6B7280; font-size: 14px;">If you didn't request this code, please ignore this email or contact support.</p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    return { success: true, sent: true };
  } catch (error) {
    console.error('Error sending email OTP:', error);
    return { success: false, error: error.message };
  }
};

// @desc    Request email OTP for 2FA fallback
// @route   POST /api/auth/2fa/email-otp
// @access  Public
const requestEmailOTP = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Don't reveal if user exists
      return res.status(200).json({ message: 'If an account exists with this email, a verification code has been sent' });
    }

    if (!user.twoFactorEnabled) {
      return res.status(400).json({ message: '2FA is not enabled for this account' });
    }

    // Generate 6-digit OTP
    const otpCode = crypto.randomInt(100000, 999999).toString();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    // Save OTP to user
    user.emailOTPCode = crypto.createHash('sha256').update(otpCode).digest('hex');
    user.emailOTPExpires = expiresAt;
    await user.save({ validateBeforeSave: false });

    // Send email
    const emailResult = await sendEmailOTP(user, otpCode);

    if (!emailResult.success) {
      return res.status(500).json({ message: 'Failed to send email OTP. Please try again later.' });
    }

    res.status(200).json({
      message: emailResult.sent 
        ? 'Verification code sent to your email' 
        : 'Verification code generated (check server logs for development)',
      expiresIn: '10 minutes'
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error requesting email OTP' });
  }
};

// Export all functions
module.exports = {
  register,
  login,
  getMe,
  logout,
  updateProfile,
  forgotPassword,
  verifyResetOTP,
  resetPassword,
  resetMasterPassword,
  setSecurityQuestions,
  generate2FA,
  verifyEnable2FA,
  disable2FA,
  verify2FA,
  regenerateBackupCodes,
  get2FAStatus,
  requestEmailOTP
};
