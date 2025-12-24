


const express = require('express');
const router = express.Router();

// Import booking controller
const bookingController = require('../controllers/bookingController');

// Import auth middleware
const { isAuthenticatedUser, isEmailVerified } = require('../middleware/auth');

// Import booking middleware
const {
  setUserForBooking,
  validateRoomOwnershipForBooking,
  validateBookingDates,
  validateGuestCapacity,
  validatePaymentAmounts,
  checkRoomAvailability,
  validateGroupBooking
} = require('../middleware/bookingMiddleware');

// Apply authentication
router.use(isAuthenticatedUser, isEmailVerified);

// ==================== BOOKING ROUTES ====================

// GET Routes
router.get('/bookings', bookingController.getAllBookings);
router.get('/bookings/stats', bookingController.getBookingStats);
router.get('/bookings/dashboard', bookingController.getBookingDashboard);
router.get('/bookings/todays-activities', bookingController.getTodaysActivities);
router.get('/bookings/search', bookingController.searchBookings);
router.get('/bookings/upcoming', bookingController.getUpcomingBookings);
router.get('/bookings/current', bookingController.getCurrentBookings);
router.get('/bookings/status/:status', bookingController.getBookingsByStatus);
router.get('/bookings/room/:roomId', bookingController.getRoomBookings);

// POST Routes
router.post('/bookings', 
  setUserForBooking,
  validateRoomOwnershipForBooking,
  validateBookingDates,
  validateGuestCapacity,
  validatePaymentAmounts,
  checkRoomAvailability,
  bookingController.createBooking
);

router.post('/bookings/group',
  setUserForBooking,
  validateRoomOwnershipForBooking,
  validateBookingDates,
  validateGuestCapacity,
  validatePaymentAmounts,
  checkRoomAvailability,
  validateGroupBooking,
  bookingController.createGroupBooking
);

router.post('/bookings/bulk-status', bookingController.bulkUpdateBookings);
router.post('/bookings/bulk-delete', bookingController.bulkDeleteBookings);

// Parameter Routes
router.get('/bookings/:id', bookingController.getSingleBooking);
router.put('/bookings/:id', bookingController.updateBooking);
router.delete('/bookings/:id', bookingController.deleteBooking);
router.put('/bookings/:id/check-in', bookingController.checkInBooking);
router.put('/bookings/:id/check-out', bookingController.checkOutBooking);

// ==================== INCOME REPORTING ROUTES ====================

// Income Routes
router.get('/income/daily', bookingController.getDailyIncome);
router.get('/income/range', bookingController.getIncomeByDateRange);
router.get('/income/monthly', bookingController.getMonthlyIncome);

module.exports = router;





// const express = require('express');
// const router = express.Router();

// // Import booking controller
// const bookingController = require('../controllers/bookingController');

// // Import auth middleware
// const { isAuthenticatedUser, isEmailVerified } = require('../middleware/auth');

// // Import booking middleware
// const {
//   setUserForBooking,
//   validateRoomOwnershipForBooking,
//   validateBookingDates,
//   validateGuestCapacity,
//   checkRoomAvailability,
//   validateGroupBooking,
//   ensureBookingOwnership,
//   ensurePaymentOwnership,
//   validateTotalAmount,
//   validatePaymentAmount,
//   validateRefundAmount,
//   validateUpdateTotalAmount
// } = require('../middleware/bookingMiddleware');

// // Apply authentication
// router.use(isAuthenticatedUser, isEmailVerified);

// // ==================== BOOKING ROUTES ====================

// // GET Routes
// router.get('/bookings', bookingController.getAllBookings);
// router.get('/bookings/stats', bookingController.getBookingStats);
// router.get('/bookings/dashboard', bookingController.getBookingDashboard);
// router.get('/bookings/todays-activities', bookingController.getTodaysActivities);
// router.get('/bookings/search', bookingController.searchBookings);
// router.get('/bookings/upcoming', bookingController.getUpcomingBookings);
// router.get('/bookings/current', bookingController.getCurrentBookings);
// router.get('/bookings/status/:status', bookingController.getBookingsByStatus);
// router.get('/bookings/room/:roomId', bookingController.getRoomBookings);

// // POST Routes
// router.post('/bookings', 
//   setUserForBooking,
//   validateRoomOwnershipForBooking,
//   validateBookingDates,
//   validateGuestCapacity,
//   validateTotalAmount,
//   checkRoomAvailability,
//   bookingController.createBooking
// );

// router.post('/bookings/group',
//   setUserForBooking,
//   validateRoomOwnershipForBooking,
//   validateBookingDates,
//   validateGuestCapacity,
//   validateTotalAmount,
//   checkRoomAvailability,
//   validateGroupBooking,
//   bookingController.createGroupBooking
// );

// router.post('/bookings/bulk-status', bookingController.bulkUpdateBookings);
// router.post('/bookings/bulk-delete', bookingController.bulkDeleteBookings);

// // Parameter Routes (Booking Operations)
// router.get('/bookings/:id', 
//   ensureBookingOwnership,
//   bookingController.getSingleBooking
// );

// router.put('/bookings/:id', 
//   ensureBookingOwnership,
//   validateUpdateTotalAmount,
//   bookingController.updateBooking
// );

// router.delete('/bookings/:id', 
//   ensureBookingOwnership,
//   bookingController.deleteBooking
// );

// router.put('/bookings/:id/check-in', 
//   ensureBookingOwnership,
//   bookingController.checkInBooking
// );

// router.put('/bookings/:id/check-out', 
//   ensureBookingOwnership,
//   bookingController.checkOutBooking
// );

// // ==================== PAYMENT ROUTES ====================

// // POST Routes for Payments
// router.post('/bookings/:id/payments',
//   ensureBookingOwnership,
//   validatePaymentAmount,
//   bookingController.makePayment
// );

// // GET Routes for Payments
// router.get('/bookings/:id/payments',
//   ensureBookingOwnership,
//   bookingController.getBookingPayments
// );

// // POST Route for Refunds
// router.post('/payments/:paymentId/refund',
//   ensurePaymentOwnership,
//   validateRefundAmount,
//   bookingController.refundPayment
// );

// // GET Payment Statistics
// router.get('/payments/stats',
//   bookingController.getPaymentStats
// );

// // ==================== INCOME REPORTING ROUTES ====================

// // Income Routes
// router.get('/income/daily', bookingController.getDailyIncome);
// router.get('/income/range', bookingController.getIncomeByDateRange);
// router.get('/income/monthly', bookingController.getMonthlyIncome);

// module.exports = router;