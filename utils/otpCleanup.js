const OTP = require('../models/OTP');

// Clean up expired OTPs
const cleanupExpiredOTPs = async () => {
  try {
    const result = await OTP.deleteMany({
      expiresAt: { $lt: new Date() }
    });
    
    console.log(`✅ Cleaned up ${result.deletedCount} expired OTPs`);
    return result.deletedCount;
  } catch (error) {
    console.error('❌ Error cleaning up expired OTPs:', error);
    throw error;
  }
};

// Clean up used OTPs
const cleanupUsedOTPs = async () => {
  try {
    const result = await OTP.deleteMany({
      isUsed: true
    });
    
    console.log(`✅ Cleaned up ${result.deletedCount} used OTPs`);
    return result.deletedCount;
  } catch (error) {
    console.error('❌ Error cleaning up used OTPs:', error);
    throw error;
  }
};

// Clean up all OTPs (for testing/development)
const cleanupAllOTPs = async () => {
  try {
    const result = await OTP.deleteMany({});
    console.log(`✅ Cleaned up all OTPs: ${result.deletedCount} records`);
    return result.deletedCount;
  } catch (error) {
    console.error('❌ Error cleaning up all OTPs:', error);
    throw error;
  }
};

module.exports = {
  cleanupExpiredOTPs,
  cleanupUsedOTPs,
  cleanupAllOTPs
};