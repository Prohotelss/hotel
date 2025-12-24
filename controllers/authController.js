const User = require('../models/User');
const OTP = require('../models/OTP');
const { sendToken } = require('../utils/jwtToken');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../utils/sendEmail');

// Rate limiting store (in production, use Redis)
const rateLimitStore = new Map();

// Simple rate limiting middleware
const rateLimit = (windowMs = 15 * 60 * 1000, maxRequests = 5) => {
  return (req, res, next) => {
    const key = `${req.ip}:${req.route.path}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old entries
    if (rateLimitStore.has(key)) {
      const requests = rateLimitStore.get(key).filter(time => time > windowStart);
      if (requests.length === 0) {
        rateLimitStore.delete(key);
      } else {
        rateLimitStore.set(key, requests);
      }
    }

    const currentRequests = rateLimitStore.get(key) || [];
    
    if (currentRequests.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        message: 'Too many requests, please try again later'
      });
    }

    currentRequests.push(now);
    rateLimitStore.set(key, currentRequests);
    next();
  };
};

// Register user
exports.registerUser = async (req, res) => {
  try {
    const { name, email, password, confirmPassword, mobileNumber, hotelInfo } = req.body;

    // Enhanced validation
    if (!name || !email || !password || !confirmPassword || !mobileNumber) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      });
    }

    // Validate hotel info if provided
    if (hotelInfo) {
      if (!hotelInfo.name || !hotelInfo.address?.street || !hotelInfo.address?.city || 
          !hotelInfo.address?.state || !hotelInfo.address?.country || !hotelInfo.address?.pincode) {
        return res.status(400).json({
          success: false,
          message: 'Complete hotel information is required including name and full address'
        });
      }
    }

    // Check if passwords match
    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match'
      });
    }

    // Password strength validation
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long'
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ // 409 Conflict
        success: false,
        message: 'User already exists with this email'
      });
    }

    // Check if mobile number already exists
    const existingMobile = await User.findOne({ mobileNumber });
    if (existingMobile) {
      return res.status(409).json({
        success: false,
        message: 'Mobile number already registered'
      });
    }

    // Create user
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      mobileNumber: mobileNumber.trim(),
      hotelInfo
    });

    // Generate email verification OTP
    const verificationOTP = await OTP.createOTP(email, 'email_verification');

    // Send verification email
    await sendVerificationEmail(user, verificationOTP);
    
    // Don't send sensitive data in response
    res.status(201).json({
      success: true,
      message: 'Registration successful. Please check your email for verification OTP.',
      data: {
        userId: user._id,
        email: user.email,
        name: user.name
      }
    });

  } catch (error) {
    console.error('Registration error:', error);
    
    // Handle duplicate key errors
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return res.status(409).json({
        success: false,
        message: `${field} already exists`
      });
    }

    // Handle validation errors
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: messages.join(', ')
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error during registration'
    });
  }
};

// Verify email with OTP
exports.verifyEmail = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Email and OTP are required'
      });
    }

    // Verify OTP
    const verificationResult = await OTP.verifyOTP(email, otp, 'email_verification');
    
    if (!verificationResult.isValid) {
      return res.status(400).json({
        success: false,
        message: verificationResult.message
      });
    }

    // Update user email verification status
    const user = await User.findOne({ email: email.toLowerCase() });
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: 'Email is already verified'
      });
    }

    user.isEmailVerified = true;
    await user.save();

    // Send token after successful verification
    sendToken(user, 200, res, 'Email verified successfully');
    
  } catch (error) {
    console.error('Email verification error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during email verification'
    });
  }
};

// Resend verification OTP
exports.resendVerificationOTP = rateLimit(60 * 1000, 3); // 3 requests per minute
exports.resendVerificationOTP = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required'
      });
    }

    const user = await User.findOne({ email: email.toLowerCase() });

    if (!user) {
      // Don't reveal if user exists or not for security
      return res.status(200).json({
        success: true,
        message: 'If the email exists, verification OTP has been sent'
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: 'Email is already verified'
      });
    }

    // Generate new verification OTP
    const verificationOTP = await OTP.createOTP(email, 'email_verification');
    await sendVerificationEmail(user, verificationOTP);

    res.status(200).json({
      success: true,
      message: 'Verification OTP sent successfully'
    });
  } catch (error) {
    console.error('Resend OTP error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while resending OTP'
    });
  }
};

// Login user
exports.loginUser = rateLimit(15 * 60 * 1000, 5); // 5 attempts per 15 minutes
exports.loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Check if email and password are provided
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please enter email and password'
      });
    }

    // Find user and include password
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

    // Use generic message for security (don't reveal if user exists)
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Check if password is correct
    const isPasswordMatched = await user.comparePassword(password);

    if (!isPasswordMatched) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Check if email is verified
    if (!user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email address first',
        requiresVerification: true,
        email: user.email
      });
    }

    // Check if access period is valid
    if (!user.isAccessValid()) {
      return res.status(403).json({
        success: false,
        message: 'Your access period has expired. Please contact administrator.',
        accessExpired: true,
        remainingTime: 0
      });
    }

    sendToken(user, 200, res, 'Login successful');
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during login'
    });
  }
};

// Forgot password
exports.forgotPassword = rateLimit(15 * 60 * 1000, 3);
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required'
      });
    }

    const user = await User.findOne({ email: email.toLowerCase() });

    // Don't reveal if email exists for security
    if (!user) {
      return res.status(200).json({
        success: true,
        message: 'If the email exists, password reset instructions have been sent'
      });
    }

    // Check if email is verified
    if (!user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email address before resetting password'
      });
    }

    // Generate password reset OTP
    const resetOTP = await OTP.createOTP(email, 'password_reset');

    // Send email
    await sendPasswordResetEmail(user, resetOTP);

    res.status(200).json({
      success: true,
      message: 'Password reset OTP sent to email'
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during password reset'
    });
  }
};

// Reset password with OTP
exports.resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword, confirmPassword } = req.body;

    // Validation
    if (!email || !otp || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters'
      });
    }

    // Verify OTP
    const verificationResult = await OTP.verifyOTP(email, otp, 'password_reset');
    
    if (!verificationResult.isValid) {
      return res.status(400).json({
        success: false,
        message: verificationResult.message
      });
    }

    // Find user
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if new password is same as old password
    const isSamePassword = await user.comparePassword(newPassword);
    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: 'New password cannot be same as old password'
      });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    // Check access period validity
    const isAccessValid = user.isAccessValid();
    const remainingTime = user.getRemainingAccessTime();

    const response = {
      success: true,
      message: 'Password reset successfully',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        isEmailVerified: user.isEmailVerified,
        accessStatus: isAccessValid ? 'active' : 'expired',
        remainingAccessTime: remainingTime
      }
    };

    if (!isAccessValid) {
      response.message = 'Password reset successful, but your access period has expired';
      response.instructions = 'Please contact administrator to renew your access period.';
    } else {
      // If access is valid, send token for auto-login
      sendToken(user, 200, res, response.message);
      return;
    }

    res.status(200).json(response);
    
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during password reset'
    });
  }
};

// Change password (when user is logged in)
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters'
      });
    }

    const user = await User.findById(req.user.id).select('+password');

    // Check current password
    const isCurrentPasswordValid = await user.comparePassword(currentPassword);
    if (!isCurrentPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Check if new password is same as old password
    const isSamePassword = await user.comparePassword(newPassword);
    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: 'New password cannot be same as old password'
      });
    }

    user.password = newPassword;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during password change'
    });
  }
};

// Get current user profile
exports.getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.status(200).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        mobileNumber: user.mobileNumber,
        role: user.role,
        hotelInfo: user.hotelInfo,
        isEmailVerified: user.isEmailVerified,
        accessPeriod: user.accessPeriod,
        remainingAccessTime: user.getRemainingAccessTime(),
        lastPasswordChange: user.lastPasswordChange,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching user data'
    });
  }
};

// Update user profile
exports.updateProfile = async (req, res) => {
  try {
    const { name, mobileNumber, hotelInfo } = req.body;
    const updates = {};

    if (name) updates.name = name.trim();
    if (mobileNumber) updates.mobileNumber = mobileNumber.trim();
    if (hotelInfo) updates.hotelInfo = hotelInfo;

    const user = await User.findByIdAndUpdate(
      req.user.id,
      updates,
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        mobileNumber: user.mobileNumber,
        hotelInfo: user.hotelInfo
      }
    });
  } catch (error) {
    console.error('Update profile error:', error);
    
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Mobile number already exists'
      });
    }

    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: messages.join(', ')
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while updating profile'
    });
  }
};

// Logout user
exports.logout = async (req, res) => {
  try {
    res.cookie('token', null, {
      expires: new Date(Date.now()),
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });

    res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during logout'
    });
  }
};

// Validate OTP without using it
exports.validateOTP = async (req, res) => {
  try {
    const { email, otp, type } = req.body;

    if (!email || !otp || !type) {
      return res.status(400).json({
        success: false,
        message: 'Email, OTP and type are required'
      });
    }

    const isValid = await OTP.isValidOTP(email, otp, type);

    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Invalid OTP'
      });
    }

    res.status(200).json({
      success: true,
      message: 'OTP is valid'
    });
  } catch (error) {
    console.error('Validate OTP error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during OTP validation'
    });
  }
};

// Check access status
exports.checkAccessStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    
    const accessStatus = {
      isValid: user.isAccessValid(),
      remainingTime: user.getRemainingAccessTime(),
      startDate: user.accessPeriod.startDate,
      endDate: user.accessPeriod.endDate,
      isActive: user.accessPeriod.isActive
    };

    res.status(200).json({
      success: true,
      data: accessStatus
    });
  } catch (error) {
    console.error('Check access status error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while checking access status'
    });
  }
};