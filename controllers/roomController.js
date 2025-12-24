
const Room = require('../models/Room');

// ==================== CREATE ROOM ====================
exports.createRoom = async (req, res) => {
  try {
    const {
      roomNumber,
      roomType,
      price,
      maxAdults,
      maxChildren,
      amenities,
      description,
      images
    } = req.body;

    // Room model's pre-save hook will validate uniqueness
    const room = await Room.create({
      roomNumber: roomNumber.toUpperCase(),
      roomType,
      price,
      maxAdults,
      maxChildren,
      amenities: amenities || [],
      description,
      images: images || [],
      user: req.user.id,
      status: 'available'
    });

    res.status(201).json({
      success: true,
      message: 'Room created successfully',
      data: room
    });
  } catch (error) {
    console.error('Create room error:', error);
    
    if (error.code === 11000 || error.name === 'ValidationError') {
      return res.status(409).json({
        success: false,
        message: 'Room number already exists for this user'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while creating room'
    });
  }
};

exports.getAllRooms = async (req, res) => {
  try {
    console.log('✅ [getAllRooms] Controller called - User:', req.user.id);
    
    const { 
      page = 1, 
      limit = 10, 
      status, 
      roomType, 
      search 
    } = req.query;

    // Build filter object
    const filter = { isActive: true };
    
    // Apply user filtering
    if (req.user.role === 'admin' && req.query.userId) {
      filter.user = req.query.userId;
    } else {
      // Regular users only see their own rooms
      filter.user = req.user.id;
    }

    if (status) filter.status = status;
    if (roomType) filter.roomType = roomType;
    
    if (search) {
      filter.$or = [
        { roomNumber: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    console.log('✅ Filter:', JSON.stringify(filter));

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Simple query
    const rooms = await Room.find(filter)
      .sort({ roomNumber: 1 })
      .skip(skip)
      .limit(limitNum);

    const totalRooms = await Room.countDocuments(filter);
    const totalPages = Math.ceil(totalRooms / limitNum);

    console.log(`✅ Found ${rooms.length} rooms`);

    res.status(200).json({
      success: true,
      data: {
        rooms,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalRooms,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });
  } catch (error) {
    console.error('❌ [getAllRooms] ERROR:', error.message);
    console.error('❌ Error stack:', error.stack);
    
    // Return proper error response
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching rooms'
    });
  }
};
const mongoose = require('mongoose'); // Make sure this is imported

exports.getSingleRoom = async (req, res) => {
  try {
    const roomId = req.params.id;
    
    console.log('🟡 [getSingleRoom] Called with ID:', roomId);
    
    // Validate the ID
    if (!roomId || roomId === 'rooms') {
      console.log('⚠️ Invalid room ID detected:', roomId);
      return res.status(400).json({
        success: false,
        message: 'Invalid room ID. Please provide a valid room ID.'
      });
    }
    
    // Check if it's a valid MongoDB ObjectId
    if (!mongoose.Types.ObjectId.isValid(roomId)) {
      console.log('⚠️ Invalid ObjectId format:', roomId);
      return res.status(400).json({
        success: false,
        message: 'Invalid room ID format. Room ID must be a valid MongoDB ObjectId.'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    console.log('🟡 Looking for room:', roomId, 'for user:', userId, 'isAdmin:', isAdmin);
    
    // Use simple findOne instead of complex method for now
    const room = await Room.findOne({
      _id: roomId,
      user: userId,
      isActive: true
    });
    
    if (!room) {
      console.log('⚠️ Room not found or access denied');
      return res.status(404).json({
        success: false,
        message: 'Room not found or access denied'
      });
    }
    
    console.log('✅ Room found:', room.roomNumber);
    
    res.status(200).json({
      success: true,
      data: room
    });
  } catch (error) {
    console.error('❌ [getSingleRoom] ERROR:', error.message);
    console.error('❌ Error stack:', error.stack);
    
    // Handle CastError specifically
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid room ID format'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching room'
    });
  }
};

// ==================== UPDATE ROOM ====================
exports.updateRoom = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const room = await Room.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found or access denied'
      });
    }

    // Use safeUpdate method from model (checks ownership)
    const updatedRoom = await room.safeUpdate(userId, req.body);
    
    res.status(200).json({
      success: true,
      message: 'Room updated successfully',
      data: updatedRoom
    });
  } catch (error) {
    console.error('Update room error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }
    
    if (error.code === 11000 || error.name === 'ValidationError') {
      return res.status(409).json({
        success: false,
        message: 'Room number already exists for this user'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while updating room'
    });
  }
};

// ==================== DELETE ROOM ====================
exports.deleteRoom = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const room = await Room.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found or access denied'
      });
    }

    // Use safeDelete method from model (checks ownership)
    await room.safeDelete(userId);

    res.status(200).json({
      success: true,
      message: 'Room deleted successfully'
    });
  } catch (error) {
    console.error('Delete room error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while deleting room'
    });
  }
};

// ==================== GET ROOM STATISTICS ====================
exports.getRoomStats = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's aggregation methods
    const [roomStats, roomTypeStats] = await Promise.all([
      Room.getRoomStats(userId, isAdmin),
      Room.getRoomTypeStats(userId, isAdmin)
    ]);

    // Get total counts
    const totalRooms = await Room.countByUser(userId, {}, isAdmin);
    const availableRooms = await Room.countByUser(userId, { status: 'available' }, isAdmin);
    const occupiedRooms = await Room.countByUser(userId, { status: 'occupied' }, isAdmin);
    const reservedRooms = await Room.countByUser(userId, { status: 'reserved' }, isAdmin);
    const maintenanceRooms = await Room.countByUser(userId, { status: 'maintenance' }, isAdmin);
    const cleaningRooms = await Room.countByUser(userId, { status: 'cleaning' }, isAdmin);

    // Calculate occupancy rate
    const occupiedCount = occupiedRooms + reservedRooms;
    const occupancyRate = totalRooms > 0 ? (occupiedCount / totalRooms * 100).toFixed(2) : 0;

    // Calculate revenue metrics
    const totalPotentialRevenue = roomStats.reduce((sum, stat) => sum + stat.totalRevenue, 0);
    const avgRoomPrice = totalRooms > 0 ? (totalPotentialRevenue / totalRooms).toFixed(2) : 0;

    // Format stats
    const formattedStats = {
      summary: {
        totalRooms,
        availableRooms,
        occupiedRooms,
        reservedRooms,
        maintenanceRooms,
        cleaningRooms,
        occupancyRate: parseFloat(occupancyRate),
        totalPotentialRevenue,
        avgRoomPrice: parseFloat(avgRoomPrice)
      },
      statusBreakdown: roomStats.reduce((acc, stat) => {
        acc[stat.status] = {
          count: stat.count,
          totalRevenue: stat.totalRevenue,
          avgPrice: stat.avgPrice,
          minPrice: stat.minPrice,
          maxPrice: stat.maxPrice
        };
        return acc;
      }, {}),
      roomTypeBreakdown: roomTypeStats.reduce((acc, stat) => {
        acc[stat.roomType] = {
          count: stat.count,
          totalRevenue: stat.totalRevenue,
          avgPrice: stat.avgPrice
        };
        return acc;
      }, {})
    };

    res.status(200).json({
      success: true,
      data: formattedStats
    });
  } catch (error) {
    console.error('Get room stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching room statistics'
    });
  }
};

// ==================== BULK UPDATE ROOM STATUS ====================
exports.bulkUpdateRoomStatus = async (req, res) => {
  try {
    const { roomIds, status } = req.body;

    if (!roomIds || !Array.isArray(roomIds) || roomIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Room IDs array is required'
      });
    }

    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Status is required'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const result = await Room.updateByUser(
      userId,
      { _id: { $in: roomIds } },
      { status: status },
      isAdmin
    );

    res.status(200).json({
      success: true,
      message: `Status updated for ${result.modifiedCount} rooms`,
      data: {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
      }
    });
  } catch (error) {
    console.error('Bulk update room status error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while bulk updating room status'
    });
  }
};

// ==================== UPDATE ROOM STATUS ====================
exports.updateRoomStatus = async (req, res) => {
  try {
    const { status } = req.body;
    
    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Status is required'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const room = await Room.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found or access denied'
      });
    }

    // Validate status transition
    const validTransitions = {
      'available': ['reserved', 'maintenance'],
      'reserved': ['occupied', 'available'],
      'occupied': ['cleaning'],
      'cleaning': ['available', 'maintenance'],
      'maintenance': ['available', 'cleaning']
    };

    const allowedTransitions = validTransitions[room.status] || [];
    if (!allowedTransitions.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot change status from ${room.status} to ${status}. Allowed transitions: ${allowedTransitions.join(', ')}`
      });
    }

    // Use safeUpdate method
    await room.safeUpdate(userId, { status });

    res.status(200).json({
      success: true,
      message: `Room status updated to ${status} successfully`,
      data: room
    });
  } catch (error) {
    console.error('Update room status error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while updating room status'
    });
  }
};

// ==================== GET AVAILABLE ROOMS ====================
exports.getAvailableRooms = async (req, res) => {
  try {
    const { roomType, maxAdults, maxChildren } = req.query;

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Build filters
    const filters = {};
    if (roomType) filters.roomType = roomType;
    if (maxAdults) filters.maxAdults = { $gte: parseInt(maxAdults) };
    if (maxChildren) filters.maxChildren = { $gte: parseInt(maxChildren) };

    // Use model's getAvailableRooms method
    const availableRooms = await Room.getAvailableRooms(userId, filters, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        availableRooms,
        count: availableRooms.length
      }
    });
  } catch (error) {
    console.error('Get available rooms error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching available rooms'
    });
  }
};

// ==================== GET ROOMS BY STATUS ====================
exports.getRoomsByStatus = async (req, res) => {
  try {
    const { status } = req.params;

    if (!['available', 'occupied', 'reserved', 'cleaning', 'maintenance'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be: available, occupied, reserved, cleaning, or maintenance'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getRoomsByStatus method
    const rooms = await Room.getRoomsByStatus(userId, status, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        status,
        rooms,
        count: rooms.length
      }
    });
  } catch (error) {
    console.error('Get rooms by status error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching rooms by status'
    });
  }
};

// ==================== GET ROOM DASHBOARD ====================
exports.getRoomDashboard = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getRoomDashboard method
    const dashboardData = await Room.getRoomDashboard(userId, isAdmin);
    
    if (!dashboardData || dashboardData.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          totalRooms: 0,
          occupancyRate: 0,
          statusCounts: {},
          typeCounts: {},
          revenue: {
            totalPotential: 0,
            averagePrice: 0,
            highestPrice: 0,
            lowestPrice: 0
          }
        }
      });
    }

    const dashboard = dashboardData[0];
    const statusCounts = dashboard.statusCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    const typeCounts = dashboard.typeCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    const revenueStats = dashboard.revenueStats[0] || {};
    
    const totalRooms = Object.values(statusCounts).reduce((sum, count) => sum + count, 0);
    const occupiedCount = (statusCounts.occupied || 0) + (statusCounts.reserved || 0);
    const occupancyRate = totalRooms > 0 ? (occupiedCount / totalRooms * 100).toFixed(2) : 0;

    res.status(200).json({
      success: true,
      data: {
        totalRooms,
        occupancyRate: parseFloat(occupancyRate),
        statusCounts,
        typeCounts,
        revenue: {
          totalPotential: revenueStats.totalRevenue || 0,
          averagePrice: revenueStats.avgPrice ? parseFloat(revenueStats.avgPrice.toFixed(2)) : 0,
          highestPrice: revenueStats.maxPrice || 0,
          lowestPrice: revenueStats.minPrice || 0
        }
      }
    });
  } catch (error) {
    console.error('Get room dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching room dashboard'
    });
  }
};

// ==================== BULK DELETE ROOMS ====================
exports.bulkDeleteRooms = async (req, res) => {
  try {
    const { roomIds } = req.body;

    if (!roomIds || !Array.isArray(roomIds) || roomIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Room IDs array is required'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const result = await Room.deleteByUser(
      userId,
      { _id: { $in: roomIds } },
      isAdmin
    );

    res.status(200).json({
      success: true,
      message: `Deleted ${result.modifiedCount} rooms`,
      data: {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
      }
    });
  } catch (error) {
    console.error('Bulk delete rooms error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while bulk deleting rooms'
    });
  }
};