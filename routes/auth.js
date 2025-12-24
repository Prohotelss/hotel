const express = require('express');
const {
  registerUser,
  loginUser,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  getCurrentUser,
  verifyEmail,
  resendVerificationOTP,
  validateOTP,
  updateProfile,
  checkAccessStatus
} = require('../controllers/authController');
const { isAuthenticatedUser, isEmailVerified } = require('../middleware/auth');

const router = express.Router();

// Public routes
router.post('/register', registerUser);
router.post('/verify-email', verifyEmail);
router.post('/resend-verification', resendVerificationOTP);
router.post('/login', loginUser);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/validate-otp', validateOTP);
router.post('/logout', logout);

// Protected routes (require authentication and email verification)
router.get('/me', isAuthenticatedUser, isEmailVerified, getCurrentUser);
router.get('/access-status', isAuthenticatedUser, isEmailVerified, checkAccessStatus);
router.put('/change-password', isAuthenticatedUser, isEmailVerified, changePassword);
router.put('/profile', isAuthenticatedUser, isEmailVerified, updateProfile);

module.exports = router;