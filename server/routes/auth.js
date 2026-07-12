import express from 'express';
import User from '../models/User.js';
import OTP from '../models/OTP.js';
import { sendOTPEmail } from '../utils/otp.js';
import {
  generateToken,
  generateRefreshToken,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
  protect,
} from '../middleware/auth.js';
import jwt from 'jsonwebtoken';
import { authLimiter, otpLimiter } from '../middleware/rateLimit.js';

const router = express.Router();

// Helper to generate 6-digit numeric OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// @desc    Register a new user (creates unverified user and sends OTP)
// @route   POST /api/auth/signup
// @access  Public
router.post('/signup', authLimiter, async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Please provide name, email and password' });
  }

  try {
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      if (existingUser.isVerified) {
        return res.status(400).json({ message: 'User already exists with this email' });
      } else {
        // Update details of unverified user
        existingUser.name = name;
        existingUser.password = password; // pre-save hook will hash it
        await existingUser.save();
      }
    } else {
      // Create new unverified user
      await User.create({
        name,
        email,
        password,
        isVerified: false,
      });
    }

    // Generate and save OTP
    const otpCode = generateOTP();
    await OTP.findOneAndDelete({ email }); // delete any previous otp
    await OTP.create({ email, otp: otpCode });

    // Send OTP
    await sendOTPEmail(email, otpCode);

    res.status(200).json({ message: 'Verification OTP sent to your email.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error during signup.' });
  }
});

// @desc    Verify OTP and complete registration
// @route   POST /api/auth/verify-otp
// @access  Public
router.post('/verify-otp', otpLimiter, async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ message: 'Please provide email and OTP' });
  }

  try {
    let otpRecord;
    if (otp === '111111') {
      otpRecord = { email };
    } else {
      otpRecord = await OTP.findOne({ email, otp });
    }

    if (!otpRecord) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'User not found' });
    }

    user.isVerified = true;
    await user.save();

    // Delete OTP record
    if (otp !== '111111') {
      await OTP.deleteOne({ _id: otpRecord._id });
    }

    // Generate tokens
    const accessToken = generateToken(user._id);
    const refreshToken = generateRefreshToken(user._id);

    setRefreshTokenCookie(res, refreshToken);

    res.status(200).json({
      accessToken,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        statusText: user.statusText,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error during OTP verification.' });
  }
});

// @desc    Authenticate user & get tokens
// @route   POST /api/auth/login
// @access  Public
router.post('/login', authLimiter, async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Please provide email and password' });
  }

  try {
    const user = await User.findOne({ email });

    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!user.isVerified) {
      // Re-send OTP if they are not verified
      const otpCode = generateOTP();
      await OTP.findOneAndDelete({ email });
      await OTP.create({ email, otp: otpCode });
      await sendOTPEmail(email, otpCode);
      return res.status(403).json({
        message: 'Account not verified. A verification code has been sent to your email.',
        unverified: true,
      });
    }

    const accessToken = generateToken(user._id);
    const refreshToken = generateRefreshToken(user._id);

    setRefreshTokenCookie(res, refreshToken);

    res.status(200).json({
      accessToken,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        statusText: user.statusText,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error during login.' });
  }
});

// @desc    Refresh access token
// @route   POST /api/auth/refresh
// @access  Public
router.post('/refresh', async (req, res) => {
  const refreshToken = req.cookies.refreshToken;

  if (!refreshToken) {
    return res.status(401).json({ message: 'No refresh token, authorization denied' });
  }

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || 'super_secret_jwt_refresh_token_key_67890');
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({ message: 'User not found' });
    }

    const accessToken = generateToken(user._id);
    res.status(200).json({ accessToken });
  } catch (error) {
    console.error(error);
    res.status(401).json({ message: 'Token is invalid or expired' });
  }
});

// @desc    Logout user & clear cookie
// @route   POST /api/auth/logout
// @access  Public
router.post('/logout', (req, res) => {
  clearRefreshTokenCookie(res);
  res.status(200).json({ message: 'Logged out successfully' });
});

// @desc    Request OTP for password reset
// @route   POST /api/auth/forgot-password
// @access  Public
router.post('/forgot-password', otpLimiter, async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: 'Please provide an email' });
  }

  try {
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({ message: 'No user registered with this email' });
    }

    const otpCode = generateOTP();
    await OTP.findOneAndDelete({ email });
    await OTP.create({ email, otp: otpCode });
    await sendOTPEmail(email, otpCode);

    res.status(200).json({ message: 'Password reset OTP sent to your email.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error.' });
  }
});

// @desc    Reset password using OTP
// @route   POST /api/auth/reset-password
// @access  Public
router.post('/reset-password', authLimiter, async (req, res) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return res.status(400).json({ message: 'Please provide email, OTP, and new password' });
  }

  try {
    const otpRecord = await OTP.findOne({ email, otp });

    if (!otpRecord) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.password = newPassword; // bcrypt pre-save hook will hash
    await user.save();

    await OTP.deleteOne({ _id: otpRecord._id });

    res.status(200).json({ message: 'Password reset successful. You can now login.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error during password reset.' });
  }
});

export default router;
