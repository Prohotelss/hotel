const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const User = require('../models/User'); // Adjust path as needed

const createAdminUser = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/hotel-management');
    console.log('Connected to MongoDB...');

    // Check if admin already exists
    const existingAdmin = await User.findOne({ email: 'admin@hotel.com' });
    if (existingAdmin) {
      console.log('Admin user already exists!');
      console.log('Email: admin@hotel.com');
      console.log('Password: Admin123456');
      process.exit(0);
    }

    // Create admin user with minimal hotel info
    const adminUser = new User({
      name: 'System Administrator',
      email: 'sagaranjana3789@gmail.com',
      password: 'Sagar@1234',
      mobileNumber: '9009067490',
      role: 'admin',
      isEmailVerified: true,
      accessPeriod: {
        startDate: new Date(),
        endDate: new Date('3099-12-31'), // Never expires
        isActive: true
      },
      hotelInfo: {
        name: 'System Administration',
        address: {
          street: 'Admin Street',
          city: 'Admin City',
          state: 'Admin State',
          country: 'Admin Country',
          pincode: '000000'
        }
      }
    });

    await adminUser.save();
    
    console.log('✅ Admin user created successfully!');
    console.log('📧 Email: admin@hotel.com');
    console.log('🔑 Password: Admin123456');
    console.log('👤 Role: admin');
    console.log('⏰ Access: Unlimited (Never expires)');
    console.log('🏨 Hotel Info: Using dummy data (can be ignored)');

  } catch (error) {
    console.error('❌ Error creating admin user:', error.message);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('Database connection closed.');
    process.exit(0);
  }
};

createAdminUser();