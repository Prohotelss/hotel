// routes/guestRoutes.js - UPDATED TO MATCH ROOM ROUTES STRUCTURE
const express = require('express');
const {
  createGuest,
  getAllGuests,
  getSingleGuest,
  updateGuest,
  deleteGuest,
  getGuestStats,
  searchGuests,
  getGuestsByBooking,
  getGuestsByRoom,
  getGuestDashboard,        // Add this if you have it
  getCurrentGuests,         // Add this if you have it
  bulkDeleteGuests,         // Add this if you have it
  checkInGuest,             // Add this if you have it  
  checkOutGuest             // Add this if you have it
} = require('../controllers/guestController');
const { 
  isAuthenticatedUser, 
  isEmailVerified 
} = require('../middleware/auth');
const {
  setUserForGuest          // Keep this for POST route only
} = require('../middleware/guestMiddleware');

const router = express.Router();

// Apply authentication ONLY (NO autoFilterUserGuests!)
router.use(isAuthenticatedUser, isEmailVerified);

// ==================== GUEST ROUTES ====================

// GET Routes - Specific first
router.get('/', getAllGuests);                     // GET /api/guests (MAIN LIST)
router.get('/stats', getGuestStats);               // GET /api/guests/stats
router.get('/dashboard', getGuestDashboard);       // GET /api/guests/dashboard (if you have it)
router.get('/current', getCurrentGuests);          // GET /api/guests/current (if you have it)
router.get('/search', searchGuests);               // GET /api/guests/search
router.get('/booking/:bookingId', getGuestsByBooking);  // GET /api/guests/booking/:bookingId
router.get('/room/:roomId', getGuestsByRoom);      // GET /api/guests/room/:roomId

// POST Routes
router.post('/', setUserForGuest, createGuest);    // POST /api/guests
router.post('/bulk-delete', bulkDeleteGuests);     // POST /api/guests/bulk-delete (if you have it)

// Parameter Routes - MUST BE LAST
router.get('/:id', getSingleGuest);                // GET /api/guests/:id
router.put('/:id', updateGuest);                   // PUT /api/guests/:id
router.put('/:id/check-in', checkInGuest);         // PUT /api/guests/:id/check-in (if you have it)
router.put('/:id/check-out', checkOutGuest);       // PUT /api/guests/:id/check-out (if you have it)
router.delete('/:id', deleteGuest);                // DELETE /api/guests/:id

module.exports = router;