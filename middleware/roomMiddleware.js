
const Room = require('../models/Room');

// ==================== DEPRECATED - DO NOT USE ====================
// Middleware to automatically filter rooms by user
// exports.autoFilterUserRooms = (req, res, next) => {
//   // THIS MIDDLEWARE CAUSES DATA LEAKS AND RACE CONDITIONS
//   // REMOVE IT FROM YOUR ROUTES COMPLETELY
// };

// ==================== SIMPLIFIED OWNERSHIP MIDDLEWARE ====================
exports.ensureRoomOwnership = async (req, res, next) => {
  try {
    const roomId = req.params.id;
    
    if (!roomId) {
      return next();
    }

    // Use the model's findByIdAndUser method for proper data isolation
    const room = await Room.findById(roomId);
    
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found'
      });
    }

    // Check ownership - using the instance method from model
    if (!room.isOwnedBy(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only manage your own rooms.'
      });
    }

    req.room = room;
    next();
  } catch (error) {
    console.error('Room ownership check error:', error);
    res.status(500).json({
      success: false,
      message: 'Error checking room ownership'
    });
  }
};

// ==================== SET USER FOR NEW ROOMS ====================
exports.setUserForRoom = (req, res, next) => {
  // Only set user for non-admin users creating new rooms
  if (req.user.role !== 'admin' && req.method === 'POST') {
    req.body.user = req.user.id;
  }
  next();
};

// ==================== REQUEST-SCOPED ROOM HELPER ====================
// Optional helper middleware that attaches a room helper to req
exports.roomHelper = (req, res, next) => {
  // Attach helper methods to request
  req.roomHelper = {
    // Get rooms for current user (with admin support)
    getRooms: async (conditions = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Room.findByUser(userId, conditions, isAdmin);
    },
    
    // Get single room with ownership check
    getRoom: async (roomId) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Room.findByIdAndUser(roomId, userId, isAdmin);
    },
    
    // Count rooms for current user
    countRooms: async (conditions = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Room.countByUser(userId, conditions, isAdmin);
    },
    
    // Check if user can access room
    canAccessRoom: async (roomId) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      
      const room = await Room.findByIdAndUser(roomId, userId, isAdmin);
      return { canAccess: !!room, room };
    }
  };
  
  next();
};