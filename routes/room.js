

const express = require('express');
const {
  createRoom,
  getAllRooms,
  getSingleRoom,
  updateRoom,
  deleteRoom,
  getRoomStats,
  bulkUpdateRoomStatus,
  updateRoomStatus,
  getAvailableRooms,
  getRoomsByStatus,
  getRoomDashboard
} = require('../controllers/roomController');
const { 
  isAuthenticatedUser, 
  isEmailVerified 
} = require('../middleware/auth');
const {
  setUserForRoom
} = require('../middleware/roomMiddleware');

const router = express.Router();

// Apply authentication (NO autoFilterUserRooms!)
router.use(isAuthenticatedUser, isEmailVerified);

// ==================== ROOM ROUTES ====================

// GET Routes - Specific first
router.get('/', getAllRooms);                     // GET /api/rooms (THIS MUST WORK!)
router.get('/stats', getRoomStats);               // GET /api/rooms/stats
router.get('/dashboard', getRoomDashboard);       // GET /api/rooms/dashboard
router.get('/available', getAvailableRooms);      // GET /api/rooms/available
router.get('/status/:status', getRoomsByStatus);  // GET /api/rooms/status/:status

// POST Routes
router.post('/', setUserForRoom, createRoom);     // POST /api/rooms
router.post('/bulk-status', bulkUpdateRoomStatus); // POST /api/rooms/bulk-status

// Parameter Routes - MUST BE LAST
router.get('/:id', getSingleRoom);                // GET /api/rooms/:id
router.put('/:id', updateRoom);                   // PUT /api/rooms/:id
router.put('/:id/status', updateRoomStatus);      // PUT /api/rooms/:id/status
router.delete('/:id', deleteRoom);                // DELETE /api/rooms/:id

module.exports = router;