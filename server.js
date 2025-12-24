




const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');

// Load environment variables
dotenv.config();

// Import database connection
const connectDatabase = require('./config/database');

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const roomRoutes = require('./routes/room');
const guestRoutes = require('./routes/guest');
const bookingRoutes = require('./routes/booking');
const expenseRoutes = require('./routes/expense');

// Initialize express app
const app = express();

// Connect to database
connectDatabase();

// ✅ FIX: CORS middleware MUST COME FIRST
app.use(cors({
  origin: process.env.CLIENT_URL || ['https://prohotels.in', 'https://www.prohotels.in'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // limit each IP to 200 requests per windowMs
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.'
  }
});
app.use(limiter);

// Body parser middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Cookie parser middleware
app.use(cookieParser());

// Welcome route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: '🏨 Welcome to Hotel Management SaaS API',
    version: '1.0.0',
    documentation: '/api/v1/docs',
    status: 'Server is running smoothly 🚀'
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api', userRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/guests', guestRoutes);
app.use('/api', bookingRoutes);
app.use('/api/expenses', expenseRoutes);

// API documentation route
app.get('/api/v1/docs', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'API Documentation',
    endpoints: {
      auth: {
        'POST /api/v1/auth/register': 'Register new user',
        'POST /api/v1/auth/verify-email': 'Verify email with OTP',
        'POST /api/v1/auth/resend-verification': 'Resend verification OTP',
        'POST /api/v1/auth/login': 'Login user',
        'POST /api/v1/auth/forgot-password': 'Forgot password',
        'POST /api/v1/auth/reset-password': 'Reset password with OTP',
        'POST /api/v1/auth/validate-otp': 'Validate OTP',
        'GET /api/v1/auth/me': 'Get current user (protected)',
        'PUT /api/v1/auth/change-password': 'Change password (protected)',
        'POST /api/v1/auth/logout': 'Logout user'
      },
      user: {
        'GET /api/v1/admin/users': 'Get all users (admin only)',
        'GET /api/v1/admin/users/stats': 'Get user statistics (admin only)',
        'GET /api/v1/admin/users/:id': 'Get single user (admin only)',
        'PUT /api/v1/admin/users/:id/access': 'Update user access (admin only)',
        'DELETE /api/v1/admin/users/:id': 'Delete user (admin only)',
        'GET /api/v1/users/:id': 'Get user profile (own data only)',
        'PUT /api/v1/profile': 'Update user profile (protected)'
      },
      room :{
        'POST /api/v1/rooms': 'Create new room (protected)',
        'GET /api/v1/rooms': 'Get all rooms (protected)',
        'GET /api/v1/rooms/stats': 'Get room statistics (protected)',
        'POST /api/v1/rooms/bulk-status': 'Bulk update room status (protected)',
        'GET /api/v1/rooms/:id': 'Get single room (ownership required)',
        'PUT /api/v1/rooms/:id': 'Update room (ownership required)',
        'DELETE /api/v1/rooms/:id': 'Delete room (ownership required)',
        'PUT /api/v1/rooms/:id/status': 'Update room status (ownership required)',
        'GET /api/v1/rooms/available': 'Get available rooms (protected)',
        'GET /api/v1/rooms/status/:status': 'Get rooms by status (protected)',
        'GET /api/v1/rooms/dashboard': 'Get room dashboard data (protected)'
      },
      guest:{
        'POST /api/v1/guests': 'Create new guest (protected)',
        'GET /api/v1/guests': 'Get all guests (protected)',
        'GET /api/v1/guests/stats': 'Get guest statistics (protected)',
        'GET /api/v1/guests/:id': 'Get single guest (ownership required)',
        'PUT /api/v1/guests/:id': 'Update guest (ownership required)',
        'DELETE /api/v1/guests/:id': 'Delete guest (ownership required)',
        'GET /api/v1/guests/search': 'Search guests (protected)',
        'GET /api/v1/guests/dashboard': 'Get guest dashboard data (protected)',
        'GET /api/v1/guests/recent': 'Get recent guests (protected)'
      },
      booking:{
        'POST /api/v1/bookings': 'Create new booking (protected)',
        'GET /api/v1/bookings': 'Get all bookings (protected)',
        'GET /api/v1/bookings/stats': 'Get booking statistics (protected)',
        'GET /api/v1/bookings/todays-activities': 'Get today\'s booking activities (protected)',
        'GET /api/v1/bookings/search': 'Search bookings (protected)',
        'GET /api/v1/bookings/:id': 'Get single booking (ownership required)',
        'PUT /api/v1/bookings/:id': 'Update booking (ownership required)',
        'DELETE /api/v1/bookings/:id': 'Delete booking (ownership required)',
        'PUT /api/v1/bookings/:id/check-in': 'Check-in booking (ownership required)',
        'PUT /api/v1/bookings/:id/check-out': 'Check-out booking (ownership required)',
        'POST /api/v1/bookings/group': 'Create group booking (protected)',
        'GET /api/v1/income/daily': 'Get daily income report (protected)',
        'GET /api/v1/income/range': 'Get income by date range (protected)',
        'GET /api/v1/income/monthly': 'Get monthly income report (protected)'
      },
      expense:{
        'POST /api/v1/expenses': 'Create new expense (protected)',
        'GET /api/v1/expenses': 'Get all expenses (protected)',
        'GET /api/v1/expenses/stats': 'Get expense statistics (protected)',
        'GET /api/v1/expenses/:id': 'Get single expense (ownership required)',
        'PUT /api/v1/expenses/:id': 'Update expense (ownership required)',
        'DELETE /api/v1/expenses/:id': 'Delete expense (ownership required)',
        'GET /api/v1/expenses/search': 'Search expenses (protected)',
        'GET /api/v1/expenses/dashboard': 'Get expense dashboard data (protected)',
        'GET /api/v1/expenses/recent': 'Get recent expenses (protected)',
        'GET /api/v1/expenses/by-category': 'Get expenses by category (protected)',

      }
    }
  });
});

// Health check route
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Handle unhandled routes - PROPER FIX
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found on this server`
  });
});

// Global error handling middleware
app.use((err, req, res, next) => {
  console.error('🚨 Global Error Handler:', err.stack);

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map(val => val.message);
    return res.status(400).json({
      success: false,
      message: 'Validation Error',
      errors: messages
    });
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(400).json({
      success: false,
      message: `${field} already exists`
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: 'Invalid token'
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'Token expired'
    });
  }

  // Default error
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// Start server
const PORT = process.env.PORT || 5000;

const server = app.listen(PORT,'0.0.0.0', () => {
  console.log(`
    🚀 Server started successfully!
    📍 Port: ${PORT}
    🌍 Environment: ${process.env.NODE_ENV}
    🗄️  Database: ${process.env.MONGODB_URI}
    📧 Email Service: ${process.env.EMAIL_SERVICE}
    👤 Default Access: 10 minutes
    🕒 Started at: ${new Date().toLocaleString()}
  `);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.log('🚨 Unhandled Rejection at:', promise, 'reason:', err);
  
  // Close server & exit process
  server.close(() => {
    process.exit(1);
  });
});

// Handle SIGTERM
process.on('SIGTERM', () => {
  console.log('👋 SIGTERM received');
  server.close(() => {
    console.log('💥 Process terminated');
  });
});

module.exports = app;