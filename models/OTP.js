const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  email: {
    type: String,
    required: [true, 'Email is required'],
    trim: true,
    lowercase: true
  },
  otp: {
    type: String,
    required: [true, 'OTP is required'],
    trim: true
  },
  type: {
    type: String,
    enum: ['email_verification', 'password_reset'],
    required: [true, 'OTP type is required']
  },
  expiresAt: {
    type: Date,
    required: [true, 'Expiry time is required'],
    index: { expires: '10m' } // Auto delete after 10 minutes
  },
  attempts: {
    type: Number,
    default: 0,
    max: 3 // Maximum 3 attempts
  },
  isUsed: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Static method to create OTP
otpSchema.statics.createOTP = async function(email, type) {
  try {
    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    
    // Set expiry to 10 minutes from now
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    
    // Delete any existing OTPs for this email and type
    await this.deleteMany({ email, type });
    
    // Create new OTP
    const otpRecord = await this.create({
      email,
      otp,
      type,
      expiresAt
    });
    
    return otp;
  } catch (error) {
    throw new Error(`Failed to create OTP: ${error.message}`);
  }
};

// Method to verify OTP
otpSchema.statics.verifyOTP = async function(email, otp, type) {
  try {
    const otpRecord = await this.findOne({
      email,
      type,
      expiresAt: { $gt: new Date() },
      isUsed: false
    });

    if (!otpRecord) {
      return { 
        isValid: false, 
        message: 'Invalid or expired OTP' 
      };
    }

    // Check attempt limit
    if (otpRecord.attempts >= 3) {
      await this.findByIdAndDelete(otpRecord._id);
      return { 
        isValid: false, 
        message: 'Too many failed attempts. OTP has been invalidated.' 
      };
    }

    // Increment attempts
    otpRecord.attempts += 1;
    
    // Check if OTP matches
    if (otpRecord.otp !== otp) {
      if (otpRecord.attempts >= 3) {
        await this.findByIdAndDelete(otpRecord._id);
        return { 
          isValid: false, 
          message: 'Too many failed attempts. OTP has been invalidated.' 
        };
      }
      
      await otpRecord.save();
      return { 
        isValid: false, 
        message: 'Invalid OTP' 
      };
    }

    // Mark OTP as used and save
    otpRecord.isUsed = true;
    await otpRecord.save();

    return { 
      isValid: true, 
      message: 'OTP verified successfully' 
    };
  } catch (error) {
    throw new Error(`OTP verification failed: ${error.message}`);
  }
};

// Method to check if OTP exists and is valid without using it
otpSchema.statics.isValidOTP = async function(email, otp, type) {
  try {
    const otpRecord = await this.findOne({
      email,
      otp,
      type,
      expiresAt: { $gt: new Date() },
      isUsed: false,
      attempts: { $lt: 3 }
    });

    return !!otpRecord;
  } catch (error) {
    throw new Error(`OTP validation failed: ${error.message}`);
  }
};

// Method to get OTP attempts remaining
otpSchema.statics.getRemainingAttempts = async function(email, type) {
  try {
    const otpRecord = await this.findOne({
      email,
      type,
      expiresAt: { $gt: new Date() },
      isUsed: false
    });

    if (!otpRecord) {
      return 0;
    }

    return 3 - otpRecord.attempts;
  } catch (error) {
    throw new Error(`Failed to get remaining attempts: ${error.message}`);
  }
};

module.exports = mongoose.model('OTP', otpSchema);