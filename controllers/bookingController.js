









const Booking = require('../models/Booking');
const Guest = require('../models/Guest');
const Room = require('../models/Room');
const mongoose = require('mongoose');

// ==================== CREATE BOOKING ====================
exports.createBooking = async (req, res) => {
  try {
    const {
      checkInDate,
      checkOutDate,
      room,
      numberOfAdults,
      numberOfChildren,
      totalAmount,
      advancePaid,
      paymentMethod,
      specialRequests,
      bookingType,
      groupName
    } = req.body;

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Verify room exists and user has access
    const roomDetails = await Room.findByIdAndUser(room, userId, isAdmin);
    
    if (!roomDetails) {
      return res.status(404).json({
        success: false,
        message: 'Room not found or access denied'
      });
    }

    // Check room capacity
    const totalGuests = (numberOfAdults || 0) + (numberOfChildren || 0);
    if (totalGuests > roomDetails.totalCapacity) {
      return res.status(400).json({
        success: false,
        message: `Room capacity exceeded. Max capacity: ${roomDetails.totalCapacity}`
      });
    }

    // Check if room is available for booking
    if (!roomDetails.isAvailableForBooking()) {
      return res.status(400).json({
        success: false,
        message: 'Room is not available for booking'
      });
    }

    // Check room availability for dates
    const isAvailable = await Booking.checkRoomAvailability(
      userId,
      room,
      checkInDate,
      checkOutDate,
      null,
      isAdmin
    );

    if (!isAvailable) {
      return res.status(409).json({
        success: false,
        message: 'Room is not available for the selected dates'
      });
    }

    // Create booking
    const booking = await Booking.create({
      checkInDate: new Date(checkInDate),
      checkOutDate: new Date(checkOutDate),
      room,
      numberOfAdults,
      numberOfChildren: numberOfChildren || 0,
      totalAmount,
      advancePaid: advancePaid || 0,
      paymentMethod: paymentMethod || 'cash',
      specialRequests: specialRequests?.trim(),
      bookingType: bookingType || 'single',
      groupName: groupName?.trim(),
      user: userId,
      status: 'confirmed'
    });

    // Update room status to reserved
    await roomDetails.safeUpdate(userId, { status: 'reserved' });

    res.status(201).json({
      success: true,
      message: 'Booking created successfully',
      data: booking
    });
  } catch (error) {
    console.error('Create booking error:', error);
    
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: messages.join(', ')
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while creating booking'
    });
  }
};

// ==================== CREATE GROUP BOOKING ====================
exports.createGroupBooking = async (req, res) => {
  try {
    const {
      guests,
      checkInDate,
      checkOutDate,
      room,
      numberOfAdults,
      numberOfChildren,
      totalAmount,
      advancePaid,
      paymentMethod,
      specialRequests,
      groupName
    } = req.body;

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Validate guests array
    if (!guests || !Array.isArray(guests) || guests.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one guest is required for group booking'
      });
    }

    // Verify room exists and user has access
    const roomDetails = await Room.findByIdAndUser(room, userId, isAdmin);
    
    if (!roomDetails) {
      return res.status(404).json({
        success: false,
        message: 'Room not found or access denied'
      });
    }

    // Check room capacity
    const totalGuests = (numberOfAdults || 0) + (numberOfChildren || 0);
    if (totalGuests > roomDetails.totalCapacity) {
      return res.status(400).json({
        success: false,
        message: `Room capacity exceeded. Max capacity: ${roomDetails.totalCapacity}`
      });
    }

    // Check if room is available for booking
    if (!roomDetails.isAvailableForBooking()) {
      return res.status(400).json({
        success: false,
        message: 'Room is not available for booking'
      });
    }

    // Check room availability for dates
    const isAvailable = await Booking.checkRoomAvailability(
      userId,
      room,
      checkInDate,
      checkOutDate,
      null,
      isAdmin
    );

    if (!isAvailable) {
      return res.status(409).json({
        success: false,
        message: 'Room is not available for the selected dates'
      });
    }

    // Check for duplicate mobile numbers
    const mobileNumbers = guests.map(guest => guest.mobileNumber);
    const uniqueMobileNumbers = [...new Set(mobileNumbers)];
    if (uniqueMobileNumbers.length !== guests.length) {
      return res.status(400).json({
        success: false,
        message: 'Duplicate mobile numbers found in guest list'
      });
    }

    // Create booking first
    const booking = await Booking.create({
      checkInDate: new Date(checkInDate),
      checkOutDate: new Date(checkOutDate),
      room,
      numberOfAdults,
      numberOfChildren: numberOfChildren || 0,
      totalAmount,
      advancePaid: advancePaid || 0,
      paymentMethod: paymentMethod || 'cash',
      specialRequests: specialRequests?.trim(),
      bookingType: 'group',
      groupName: groupName?.trim() || `Group ${Date.now().toString().slice(-6)}`,
      user: userId,
      status: 'confirmed'
    });

    // Create guests
    const guestPromises = guests.map(async (guestData) => {
      const guest = await Guest.create({
        firstName: guestData.firstName.trim(),
        lastName: guestData.lastName.trim(),
        mobileNumber: guestData.mobileNumber,
        idType: guestData.idType,
        idNumber: guestData.idNumber?.trim().toUpperCase(),
        address: guestData.address,
        booking: booking._id,
        room,
        user: userId
      });
      return guest._id;
    });

    const guestIds = await Promise.all(guestPromises);

    // Update booking with guest references
    booking.guests = guestIds;
    booking.primaryGuest = guestIds[0];
    await booking.save();

    // Update room status
    await roomDetails.safeUpdate(userId, { status: 'reserved' });

    res.status(201).json({
      success: true,
      message: `Group booking created successfully with ${guests.length} guests`,
      data: booking
    });
  } catch (error) {
    console.error('Create group booking error:', error);
    
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate mobile number found'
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
      message: 'Internal server error while creating group booking'
    });
  }
};

// ==================== GET ALL BOOKINGS ====================
exports.getAllBookings = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      status, 
      bookingType, 
      search,
      fromDate,
      toDate
    } = req.query;

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Build filter object
    const filter = { isActive: true };
    
    // Apply user filtering
    if (!isAdmin) {
      filter.user = userId;
    } else if (req.query.userId) {
      filter.user = req.query.userId;
    }

    if (status) filter.status = status;
    if (bookingType) filter.bookingType = bookingType;
    
    // Date range filter
    if (fromDate || toDate) {
      filter.checkInDate = {};
      if (fromDate) filter.checkInDate.$gte = new Date(fromDate);
      if (toDate) filter.checkInDate.$lte = new Date(toDate);
    }
    
    if (search) {
      filter.$or = [
        { bookingReference: { $regex: search, $options: 'i' } },
        { groupName: { $regex: search, $options: 'i' } }
      ];
    }

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Query with sort
    const bookings = await Booking.find(filter)
      .populate('room', 'roomNumber roomType price')
      .populate('primaryGuest', 'firstName lastName mobileNumber')
      .sort({ checkInDate: -1 })
      .skip(skip)
      .limit(limitNum);

    const totalBookings = await Booking.countDocuments(filter);
    const totalPages = Math.ceil(totalBookings / limitNum);

    res.status(200).json({
      success: true,
      data: {
        bookings,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalBookings,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });
  } catch (error) {
    console.error('Get all bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching bookings'
    });
  }
};



// ==================== GET SINGLE BOOKING ====================
exports.getSingleBooking = async (req, res) => {
  try {
    const bookingId = req.params.id;
    
    // Validate the ID
    if (!bookingId || bookingId === 'bookings') {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking ID. Please provide a valid booking ID.'
      });
    }
    
    // Check if it's a valid MongoDB ObjectId
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking ID format. Booking ID must be a valid MongoDB ObjectId.'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    // Use model's findByIdAndUser method WITH POPULATE
    const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin)
      .populate('room', 'roomNumber roomType price maxAdults maxChildren totalCapacity status')
      .populate('primaryGuest', 'firstName lastName mobileNumber idType idNumber address')
      .populate('guests', 'firstName lastName mobileNumber idType idNumber address createdAt'); // Add this line
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or access denied'
      });
    }
    
    res.status(200).json({
      success: true,
      data: booking
    });
  } catch (error) {
    console.error('Get single booking error:', error);
    
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking ID format'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching booking'
    });
  }
};




// // ==================== GET SINGLE BOOKING ====================
// exports.getSingleBooking = async (req, res) => {
//   try {
//     const bookingId = req.params.id;
    
//     // Validate the ID
//     if (!bookingId || bookingId === 'bookings') {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid booking ID. Please provide a valid booking ID.'
//       });
//     }
    
//     // Check if it's a valid MongoDB ObjectId
//     if (!mongoose.Types.ObjectId.isValid(bookingId)) {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid booking ID format. Booking ID must be a valid MongoDB ObjectId.'
//       });
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     // Use model's findByIdAndUser method
//     const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }
    
//     res.status(200).json({
//       success: true,
//       data: booking
//     });
//   } catch (error) {
//     console.error('Get single booking error:', error);
    
//     if (error.name === 'CastError') {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid booking ID format'
//       });
//     }
    
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching booking'
//     });
//   }
// };







// In your updateBooking function, add this payment validation logic:
exports.updateBooking = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const booking = await Booking.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or access denied'
      });
    }

    // Payment validation
    const { advancePaid, totalAmount } = req.body;
    
    // Check if advance paid is being updated
    if (advancePaid !== undefined) {
      // Validate advance payment doesn't exceed total amount
      if (advancePaid > totalAmount || advancePaid > booking.totalAmount) {
        const maxAdvance = totalAmount || booking.totalAmount;
        return res.status(400).json({
          success: false,
          message: `Advance payment cannot exceed total amount (Max: ${maxAdvance})`
        });
      }
      
      // Validate advance payment is not negative
      if (advancePaid < 0) {
        return res.status(400).json({
          success: false,
          message: 'Advance payment cannot be negative'
        });
      }
    }

    // Check if total amount is being updated
    if (totalAmount !== undefined) {
      // Validate total amount is not less than already paid advance
      const currentAdvancePaid = advancePaid !== undefined ? advancePaid : booking.advancePaid;
      if (totalAmount < currentAdvancePaid) {
        return res.status(400).json({
          success: false,
          message: `Total amount cannot be less than advance paid (Min: ${currentAdvancePaid})`
        });
      }
      
      // Validate total amount is positive
      if (totalAmount <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Total amount must be greater than 0'
        });
      }
    }

    // Check for overlapping bookings if dates are being changed
    const { checkInDate, checkOutDate, room: newRoomId } = req.body;
    
    if ((checkInDate || checkOutDate || newRoomId) && booking.status !== 'cancelled') {
      const roomId = newRoomId || booking.room;
      const newCheckIn = checkInDate ? new Date(checkInDate) : booking.checkInDate;
      const newCheckOut = checkOutDate ? new Date(checkOutDate) : booking.checkOutDate;

      const isAvailable = await Booking.checkRoomAvailability(
        userId,
        roomId,
        newCheckIn,
        newCheckOut,
        booking._id,
        isAdmin
      );

      if (!isAvailable) {
        return res.status(409).json({
          success: false,
          message: 'Room is not available for the selected dates'
        });
      }

      if (newRoomId && newRoomId.toString() !== booking.room.toString()) {
        const newRoom = await Room.findByIdAndUser(newRoomId, userId, isAdmin);
        if (!newRoom) {
          return res.status(404).json({
            success: false,
            message: 'New room not found or access denied'
          });
        }
      }
    }

    // Calculate remaining amount for audit trail
    const updatedAdvancePaid = advancePaid !== undefined ? advancePaid : booking.advancePaid;
    const updatedTotalAmount = totalAmount !== undefined ? totalAmount : booking.totalAmount;
    const remainingAmount = updatedTotalAmount - updatedAdvancePaid;

    // Update payment-related fields
    if (advancePaid !== undefined || totalAmount !== undefined) {
      req.body.remainingAmount = remainingAmount;
      req.body.paymentStatus = remainingAmount === 0 ? 'fully_paid' : 'partially_paid';
      
      // Record payment change in audit trail
      if (advancePaid !== booking.advancePaid) {
        req.body.paymentHistory = [
          ...(booking.paymentHistory || []),
          {
            date: new Date(),
            previousAmount: booking.advancePaid,
            newAmount: advancePaid,
            difference: advancePaid - booking.advancePaid,
            changedBy: userId,
            notes: req.body.paymentNotes || 'Advance payment updated'
          }
        ];
      }
    }

    // Use safeUpdate method from model
    const updatedBooking = await booking.safeUpdate(userId, req.body);
    
    // Update room status based on booking status
    if (updatedBooking.status === 'checked_in') {
      await Room.findByIdAndUpdate(updatedBooking.room, { status: 'occupied' });
    } else if (updatedBooking.status === 'checked_out') {
      await Room.findByIdAndUpdate(updatedBooking.room, { status: 'cleaning' });
    } else if (updatedBooking.status === 'cancelled') {
      await Room.findByIdAndUpdate(updatedBooking.room, { status: 'available' });
    }

    res.status(200).json({
      success: true,
      message: 'Booking updated successfully',
      data: updatedBooking
    });
  } catch (error) {
    console.error('Update booking error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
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
      message: 'Internal server error while updating booking'
    });
  }
};




// // ==================== UPDATE BOOKING ====================
// exports.updateBooking = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const booking = await Booking.findByIdAndUser(
//       req.params.id,
//       userId,
//       isAdmin
//     );
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     // Check for overlapping bookings if dates are being changed
//     const { checkInDate, checkOutDate, room: newRoomId } = req.body;
    
//     if ((checkInDate || checkOutDate || newRoomId) && booking.status !== 'cancelled') {
//       const roomId = newRoomId || booking.room;
//       const newCheckIn = checkInDate ? new Date(checkInDate) : booking.checkInDate;
//       const newCheckOut = checkOutDate ? new Date(checkOutDate) : booking.checkOutDate;

//       // Use model's checkRoomAvailability method
//       const isAvailable = await Booking.checkRoomAvailability(
//         userId,
//         roomId,
//         newCheckIn,
//         newCheckOut,
//         booking._id,
//         isAdmin
//       );

//       if (!isAvailable) {
//         return res.status(409).json({
//           success: false,
//           message: 'Room is not available for the selected dates'
//         });
//       }

//       // If room is changing, check if user has access to new room
//       if (newRoomId && newRoomId.toString() !== booking.room.toString()) {
//         const newRoom = await Room.findByIdAndUser(newRoomId, userId, isAdmin);
//         if (!newRoom) {
//           return res.status(404).json({
//             success: false,
//             message: 'New room not found or access denied'
//           });
//         }
//       }
//     }

//     // Use safeUpdate method from model
//     const updatedBooking = await booking.safeUpdate(userId, req.body);
    
//     // Update room status based on booking status
//     if (updatedBooking.status === 'checked_in') {
//       await Room.findByIdAndUpdate(updatedBooking.room, { status: 'occupied' });
//     } else if (updatedBooking.status === 'checked_out') {
//       await Room.findByIdAndUpdate(updatedBooking.room, { status: 'cleaning' });
//     } else if (updatedBooking.status === 'cancelled') {
//       await Room.findByIdAndUpdate(updatedBooking.room, { status: 'available' });
//     }

//     res.status(200).json({
//       success: true,
//       message: 'Booking updated successfully',
//       data: updatedBooking
//     });
//   } catch (error) {
//     console.error('Update booking error:', error);
    
//     if (error.message.includes('Access denied')) {
//       return res.status(403).json({
//         success: false,
//         message: error.message
//       });
//     }
    
//     if (error.name === 'ValidationError') {
//       const messages = Object.values(error.errors).map(err => err.message);
//       return res.status(400).json({
//         success: false,
//         message: messages.join(', ')
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while updating booking'
//     });
//   }
// };

// ==================== DELETE BOOKING ====================
exports.deleteBooking = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const booking = await Booking.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or access denied'
      });
    }

    // Use safeDelete method from model
    await booking.safeDelete(userId);

    // Update room status back to available
    await Room.findByIdAndUpdate(booking.room, { status: 'available' });

    // Soft delete associated guests
    await Guest.updateMany(
      { booking: booking._id },
      { isActive: false }
    );

    res.status(200).json({
      success: true,
      message: 'Booking deleted successfully'
    });
  } catch (error) {
    console.error('Delete booking error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while deleting booking'
    });
  }
};

// ==================== CHECK-IN BOOKING ====================
exports.checkInBooking = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const booking = await Booking.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or access denied'
      });
    }

    // Use checkIn method from model
    await booking.checkIn(userId);

    res.status(200).json({
      success: true,
      message: 'Booking checked in successfully',
      data: booking
    });
  } catch (error) {
    console.error('Check-in booking error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    if (error.message.includes('already checked in') || 
        error.message.includes('cannot check in')) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error during check-in'
    });
  }
};

// ==================== CHECK-OUT BOOKING ====================
exports.checkOutBooking = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const booking = await Booking.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or access denied'
      });
    }

    // Use checkOut method from model
    await booking.checkOut(userId);

    res.status(200).json({
      success: true,
      message: 'Booking checked out successfully',
      data: booking
    });
  } catch (error) {
    console.error('Check-out booking error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    if (error.message.includes('already checked out') || 
        error.message.includes('cannot check out')) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error during check-out'
    });
  }
};

// ==================== GET BOOKING STATISTICS ====================
exports.getBookingStats = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's aggregation methods
    const bookingStats = await Booking.getBookingStats(userId, isAdmin);

    // Get active bookings count
    const activeBookings = await Booking.countByUser(userId, {
      status: { $in: ['confirmed', 'checked_in'] },
      checkInDate: { $lte: new Date() },
      checkOutDate: { $gte: new Date() }
    }, isAdmin);

    // Calculate summary
    const totalRevenue = bookingStats.reduce((sum, stat) => sum + stat.totalRevenue, 0);
    const totalAdvance = bookingStats.reduce((sum, stat) => sum + stat.totalAdvance, 0);

    // Format stats
    const formattedStats = {
      summary: {
        totalBookings: bookingStats.reduce((sum, stat) => sum + stat.count, 0),
        activeBookings,
        totalRevenue,
        totalAdvance,
        pendingAmount: totalRevenue - totalAdvance,
        collectionRate: totalRevenue > 0 ? ((totalAdvance / totalRevenue) * 100).toFixed(2) : 0
      },
      statusBreakdown: bookingStats.reduce((acc, stat) => {
        acc[stat.status] = {
          count: stat.count,
          totalRevenue: stat.totalRevenue,
          totalAdvance: stat.totalAdvance,
          remainingAmount: stat.remainingAmount,
          avgAmount: stat.avgAmount,
          minAmount: stat.minAmount,
          maxAmount: stat.maxAmount
        };
        return acc;
      }, {})
    };

    res.status(200).json({
      success: true,
      data: formattedStats
    });
  } catch (error) {
    console.error('Get booking stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching booking statistics'
    });
  }
};

// ==================== GET TODAY'S ACTIVITIES ====================
exports.getTodaysActivities = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Use model's static methods
    const todaysCheckIns = await Booking.findByUser(userId, {
      checkInDate: { $gte: today, $lt: tomorrow }
    }, isAdmin);

    const todaysCheckOuts = await Booking.findByUser(userId, {
      checkOutDate: { $gte: today, $lt: tomorrow }
    }, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        todaysCheckIns,
        todaysCheckOuts,
        checkInCount: todaysCheckIns.length,
        checkOutCount: todaysCheckOuts.length
      }
    });
  } catch (error) {
    console.error('Get todays activities error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching todays activities'
    });
  }
};

// ==================== SEARCH BOOKINGS ====================
exports.searchBookings = async (req, res) => {
  try {
    const { query } = req.query;

    if (!query || query.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Search query must be at least 2 characters long'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's searchBookings method
    const bookings = await Booking.searchBookings(userId, query, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        bookings,
        count: bookings.length
      }
    });
  } catch (error) {
    console.error('Search bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while searching bookings'
    });
  }
};

// ==================== GET DAILY INCOME ====================
exports.getDailyIncome = async (req, res) => {
  try {
    const { date } = req.query;
    
    if (!date) {
      return res.status(400).json({
        success: false,
        message: 'Date is required (format: YYYY-MM-DD)'
      });
    }

    const startDate = new Date(date);
    startDate.setHours(0, 0, 0, 0);
    
    const endDate = new Date(date);
    endDate.setHours(23, 59, 59, 999);

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const dailyBookings = await Booking.find({
      user: userId,
      isActive: true,
      status: { $in: ['confirmed', 'checked_in', 'checked_out'] },
      $or: [
        {
          checkInDate: { $lte: endDate },
          checkOutDate: { $gte: startDate }
        },
        {
          createdAt: { $gte: startDate, $lte: endDate }
        }
      ]
    })
    .populate('room', 'roomNumber roomType')
    .populate('primaryGuest', 'firstName lastName');

    const totalAdvance = dailyBookings.reduce((sum, booking) => sum + booking.advancePaid, 0);
    const totalRevenue = dailyBookings.reduce((sum, booking) => sum + booking.totalAmount, 0);

    res.status(200).json({
      success: true,
      data: {
        date: date,
        summary: {
          totalAdvanceReceived: totalAdvance,
          totalBookings: dailyBookings.length,
          totalPotentialRevenue: totalRevenue,
          pendingAmount: totalRevenue - totalAdvance,
          collectionRate: totalRevenue > 0 ? ((totalAdvance / totalRevenue) * 100).toFixed(2) : 0
        },
        bookings: dailyBookings
      }
    });
  } catch (error) {
    console.error('Get daily income error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching daily income'
    });
  }
};

// ==================== GET INCOME BY DATE RANGE ====================
exports.getIncomeByDateRange = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required (format: YYYY-MM-DD)'
      });
    }

    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    if (start > end) {
      return res.status(400).json({
        success: false,
        message: 'Start date cannot be after end date'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const bookings = await Booking.find({
      user: userId,
      isActive: true,
      status: { $in: ['confirmed', 'checked_in', 'checked_out'] },
      $or: [
        {
          checkInDate: { $lte: end },
          checkOutDate: { $gte: start }
        },
        {
          createdAt: { $gte: start, $lte: end }
        }
      ]
    });

    const totalAdvance = bookings.reduce((sum, booking) => sum + booking.advancePaid, 0);
    const totalRevenue = bookings.reduce((sum, booking) => sum + booking.totalAmount, 0);

    res.status(200).json({
      success: true,
      data: {
        dateRange: {
          startDate: startDate,
          endDate: endDate,
          totalDays: Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1
        },
        summary: {
          totalAdvanceReceived: totalAdvance,
          totalBookings: bookings.length,
          totalPotentialRevenue: totalRevenue,
          pendingAmount: totalRevenue - totalAdvance,
          collectionRate: totalRevenue > 0 ? ((totalAdvance / totalRevenue) * 100).toFixed(2) : 0
        },
        bookings: bookings.length
      }
    });
  } catch (error) {
    console.error('Get income by date range error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching income by date range'
    });
  }
};

// ==================== GET MONTHLY INCOME ====================
exports.getMonthlyIncome = async (req, res) => {
  try {
    const { year, month } = req.query;
    const currentYear = year || new Date().getFullYear();
    const currentMonth = month || new Date().getMonth() + 1;

    const startDate = new Date(currentYear, currentMonth - 1, 1);
    const endDate = new Date(currentYear, currentMonth, 0, 23, 59, 59, 999);

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const bookings = await Booking.find({
      user: userId,
      isActive: true,
      status: { $in: ['confirmed', 'checked_in', 'checked_out'] },
      $or: [
        {
          checkInDate: { $lte: endDate },
          checkOutDate: { $gte: startDate }
        },
        {
          createdAt: { $gte: startDate, $lte: endDate }
        }
      ]
    });

    const totalAdvance = bookings.reduce((sum, booking) => sum + booking.advancePaid, 0);
    const totalRevenue = bookings.reduce((sum, booking) => sum + booking.totalAmount, 0);

    res.status(200).json({
      success: true,
      data: {
        period: {
          year: currentYear,
          month: currentMonth,
          monthName: new Date(currentYear, currentMonth - 1).toLocaleString('default', { month: 'long' })
        },
        summary: {
          totalAdvanceReceived: totalAdvance,
          totalBookings: bookings.length,
          totalPotentialRevenue: totalRevenue,
          pendingAmount: totalRevenue - totalAdvance,
          collectionRate: totalRevenue > 0 ? ((totalAdvance / totalRevenue) * 100).toFixed(2) : 0
        },
        bookings: bookings.length
      }
    });
  } catch (error) {
    console.error('Get monthly income error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching monthly income'
    });
  }
};

// ==================== GET BOOKING DASHBOARD ====================
exports.getBookingDashboard = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getBookingDashboard method
    const dashboardData = await Booking.getBookingDashboard(userId, isAdmin);
    
    if (!dashboardData || dashboardData.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          totalBookings: 0,
          activeBookings: 0,
          statusCounts: {},
          paymentStatusCounts: {},
          revenue: {
            totalRevenue: 0,
            totalAdvance: 0,
            avgBookingValue: 0,
            bookingCount: 0
          },
          recentBookings: []
        }
      });
    }

    const dashboard = dashboardData[0];
    
    // Parse dashboard data
    const statusCounts = dashboard.statusCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    const paymentStatusCounts = dashboard.paymentStatusCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    const revenueStats = dashboard.revenueStats[0] || {};
    const recentBookings = dashboard.recentBookings || [];

    // Calculate active bookings
    const activeBookings = (statusCounts.confirmed || 0) + (statusCounts.checked_in || 0);

    res.status(200).json({
      success: true,
      data: {
        totalBookings: revenueStats.bookingCount || 0,
        activeBookings,
        statusCounts,
        paymentStatusCounts,
        revenue: {
          totalRevenue: revenueStats.totalRevenue || 0,
          totalAdvance: revenueStats.totalAdvance || 0,
          avgBookingValue: revenueStats.avgBookingValue ? parseFloat(revenueStats.avgBookingValue.toFixed(2)) : 0,
          bookingCount: revenueStats.bookingCount || 0
        },
        recentBookings
      }
    });
  } catch (error) {
    console.error('Get booking dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching booking dashboard'
    });
  }
};

// ==================== GET UPCOMING BOOKINGS ====================
exports.getUpcomingBookings = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getUpcomingBookings method
    const upcomingBookings = await Booking.getUpcomingBookings(userId, {}, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        upcomingBookings,
        count: upcomingBookings.length
      }
    });
  } catch (error) {
    console.error('Get upcoming bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching upcoming bookings'
    });
  }
};

// ==================== GET CURRENT BOOKINGS ====================
exports.getCurrentBookings = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getCurrentBookings method
    const currentBookings = await Booking.getCurrentBookings(userId, {}, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        currentBookings,
        count: currentBookings.length
      }
    });
  } catch (error) {
    console.error('Get current bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching current bookings'
    });
  }
};

// ==================== GET BOOKINGS BY STATUS ====================
exports.getBookingsByStatus = async (req, res) => {
  try {
    const { status } = req.params;

    if (!['confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be: confirmed, checked_in, checked_out, cancelled, or no_show'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getBookingsByStatus method
    const bookings = await Booking.getBookingsByStatus(userId, status, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        status,
        bookings,
        count: bookings.length
      }
    });
  } catch (error) {
    console.error('Get bookings by status error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching bookings by status'
    });
  }
};

// ==================== GET ROOM BOOKINGS ====================
exports.getRoomBookings = async (req, res) => {
  try {
    const { roomId } = req.params;

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getRoomBookings method
    const roomBookings = await Booking.getRoomBookings(userId, roomId, {}, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        roomId,
        bookings: roomBookings,
        count: roomBookings.length
      }
    });
  } catch (error) {
    console.error('Get room bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching room bookings'
    });
  }
};

// ==================== BULK UPDATE BOOKINGS ====================
exports.bulkUpdateBookings = async (req, res) => {
  try {
    const { bookingIds, status } = req.body;

    if (!bookingIds || !Array.isArray(bookingIds) || bookingIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Booking IDs array is required'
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

    const result = await Booking.updateByUser(
      userId,
      { _id: { $in: bookingIds } },
      { status: status },
      isAdmin
    );

    res.status(200).json({
      success: true,
      message: `Status updated for ${result.modifiedCount} bookings`,
      data: {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
      }
    });
  } catch (error) {
    console.error('Bulk update bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while bulk updating bookings'
    });
  }
};

// ==================== BULK DELETE BOOKINGS ====================
exports.bulkDeleteBookings = async (req, res) => {
  try {
    const { bookingIds } = req.body;

    if (!bookingIds || !Array.isArray(bookingIds) || bookingIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Booking IDs array is required'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const result = await Booking.deleteByUser(
      userId,
      { _id: { $in: bookingIds } },
      isAdmin
    );

    res.status(200).json({
      success: true,
      message: `Deleted ${result.modifiedCount} bookings`,
      data: {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
      }
    });
  } catch (error) {
    console.error('Bulk delete bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while bulk deleting bookings'
    });
  }
};





// const Booking = require('../models/Booking');
// const Guest = require('../models/Guest');
// const Room = require('../models/Room');
// const Payment = require('../models/Payment'); // Import Payment model
// const mongoose = require('mongoose');

// // ==================== CREATE BOOKING ====================
// exports.createBooking = async (req, res) => {
//   try {
//     const {
//       checkInDate,
//       checkOutDate,
//       room,
//       numberOfAdults,
//       numberOfChildren,
//       totalAmount,
//       paymentMethod,
//       specialRequests,
//       bookingType,
//       groupName,
//       initialPayment // New: optional initial payment
//     } = req.body;

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Verify room exists and user has access
//     const roomDetails = await Room.findByIdAndUser(room, userId, isAdmin);
    
//     if (!roomDetails) {
//       return res.status(404).json({
//         success: false,
//         message: 'Room not found or access denied'
//       });
//     }

//     // Check room capacity
//     const totalGuests = (numberOfAdults || 0) + (numberOfChildren || 0);
//     if (totalGuests > roomDetails.totalCapacity) {
//       return res.status(400).json({
//         success: false,
//         message: `Room capacity exceeded. Max capacity: ${roomDetails.totalCapacity}`
//       });
//     }

//     // Check if room is available for booking
//     if (!roomDetails.isAvailableForBooking()) {
//       return res.status(400).json({
//         success: false,
//         message: 'Room is not available for booking'
//       });
//     }

//     // Check room availability for dates
//     const isAvailable = await Booking.checkRoomAvailability(
//       userId,
//       room,
//       checkInDate,
//       checkOutDate,
//       null,
//       isAdmin
//     );

//     if (!isAvailable) {
//       return res.status(409).json({
//         success: false,
//         message: 'Room is not available for the selected dates'
//       });
//     }

//     // Create booking WITHOUT payment fields
//     const booking = await Booking.create({
//       checkInDate: new Date(checkInDate),
//       checkOutDate: new Date(checkOutDate),
//       room,
//       numberOfAdults,
//       numberOfChildren: numberOfChildren || 0,
//       totalAmount,
//       specialRequests: specialRequests?.trim(),
//       bookingType: bookingType || 'single',
//       groupName: groupName?.trim(),
//       user: userId,
//       status: 'confirmed'
//     });

//     // Create initial payment if provided
//     if (initialPayment && initialPayment.amount > 0) {
//       await Payment.create({
//         booking: booking._id,
//         user: userId,
//         amount: initialPayment.amount,
//         paymentType: initialPayment.paymentType || 'advance',
//         paymentMethod: initialPayment.paymentMethod || paymentMethod || 'cash',
//         transactionId: initialPayment.transactionId,
//         notes: initialPayment.notes || 'Initial payment for booking'
//       });
//     }

//     // Update room status to reserved
//     await roomDetails.safeUpdate(userId, { status: 'reserved' });

//     // Get payment summary for response
//     const paymentSummary = await booking.getPaymentSummary(userId);

//     res.status(201).json({
//       success: true,
//       message: 'Booking created successfully',
//       data: {
//         booking,
//         paymentSummary
//       }
//     });
//   } catch (error) {
//     console.error('Create booking error:', error);
    
//     if (error.name === 'ValidationError') {
//       const messages = Object.values(error.errors).map(err => err.message);
//       return res.status(400).json({
//         success: false,
//         message: messages.join(', ')
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while creating booking'
//     });
//   }
// };

// // ==================== CREATE GROUP BOOKING ====================
// exports.createGroupBooking = async (req, res) => {
//   try {
//     const {
//       guests,
//       checkInDate,
//       checkOutDate,
//       room,
//       numberOfAdults,
//       numberOfChildren,
//       totalAmount,
//       paymentMethod,
//       specialRequests,
//       groupName,
//       initialPayment // New: optional initial payment
//     } = req.body;

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Validate guests array
//     if (!guests || !Array.isArray(guests) || guests.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: 'At least one guest is required for group booking'
//       });
//     }

//     // Verify room exists and user has access
//     const roomDetails = await Room.findByIdAndUser(room, userId, isAdmin);
    
//     if (!roomDetails) {
//       return res.status(404).json({
//         success: false,
//         message: 'Room not found or access denied'
//       });
//     }

//     // Check room capacity
//     const totalGuests = (numberOfAdults || 0) + (numberOfChildren || 0);
//     if (totalGuests > roomDetails.totalCapacity) {
//       return res.status(400).json({
//         success: false,
//         message: `Room capacity exceeded. Max capacity: ${roomDetails.totalCapacity}`
//       });
//     }

//     // Check if room is available for booking
//     if (!roomDetails.isAvailableForBooking()) {
//       return res.status(400).json({
//         success: false,
//         message: 'Room is not available for booking'
//       });
//     }

//     // Check room availability for dates
//     const isAvailable = await Booking.checkRoomAvailability(
//       userId,
//       room,
//       checkInDate,
//       checkOutDate,
//       null,
//       isAdmin
//     );

//     if (!isAvailable) {
//       return res.status(409).json({
//         success: false,
//         message: 'Room is not available for the selected dates'
//       });
//     }

//     // Check for duplicate mobile numbers
//     const mobileNumbers = guests.map(guest => guest.mobileNumber);
//     const uniqueMobileNumbers = [...new Set(mobileNumbers)];
//     if (uniqueMobileNumbers.length !== guests.length) {
//       return res.status(400).json({
//         success: false,
//         message: 'Duplicate mobile numbers found in guest list'
//       });
//     }

//     // Create booking WITHOUT payment fields
//     const booking = await Booking.create({
//       checkInDate: new Date(checkInDate),
//       checkOutDate: new Date(checkOutDate),
//       room,
//       numberOfAdults,
//       numberOfChildren: numberOfChildren || 0,
//       totalAmount,
//       specialRequests: specialRequests?.trim(),
//       bookingType: 'group',
//       groupName: groupName?.trim() || `Group ${Date.now().toString().slice(-6)}`,
//       user: userId,
//       status: 'confirmed'
//     });

//     // Create initial payment if provided
//     if (initialPayment && initialPayment.amount > 0) {
//       await Payment.create({
//         booking: booking._id,
//         user: userId,
//         amount: initialPayment.amount,
//         paymentType: initialPayment.paymentType || 'advance',
//         paymentMethod: initialPayment.paymentMethod || paymentMethod || 'cash',
//         transactionId: initialPayment.transactionId,
//         notes: initialPayment.notes || 'Initial payment for group booking'
//       });
//     }

//     // Create guests
//     const guestPromises = guests.map(async (guestData) => {
//       const guest = await Guest.create({
//         firstName: guestData.firstName.trim(),
//         lastName: guestData.lastName.trim(),
//         mobileNumber: guestData.mobileNumber,
//         idType: guestData.idType,
//         idNumber: guestData.idNumber?.trim().toUpperCase(),
//         address: guestData.address,
//         booking: booking._id,
//         room,
//         user: userId
//       });
//       return guest._id;
//     });

//     const guestIds = await Promise.all(guestPromises);

//     // Update booking with guest references
//     booking.guests = guestIds;
//     booking.primaryGuest = guestIds[0];
//     await booking.save();

//     // Update room status
//     await roomDetails.safeUpdate(userId, { status: 'reserved' });

//     // Get payment summary for response
//     const paymentSummary = await booking.getPaymentSummary(userId);

//     res.status(201).json({
//       success: true,
//       message: `Group booking created successfully with ${guests.length} guests`,
//       data: {
//         booking,
//         paymentSummary
//       }
//     });
//   } catch (error) {
//     console.error('Create group booking error:', error);
    
//     if (error.code === 11000) {
//       return res.status(409).json({
//         success: false,
//         message: 'Duplicate mobile number found'
//       });
//     }

//     if (error.name === 'ValidationError') {
//       const messages = Object.values(error.errors).map(err => err.message);
//       return res.status(400).json({
//         success: false,
//         message: messages.join(', ')
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while creating group booking'
//     });
//   }
// };

// // ==================== GET ALL BOOKINGS ====================
// exports.getAllBookings = async (req, res) => {
//   try {
//     const { 
//       page = 1, 
//       limit = 10, 
//       status, 
//       bookingType, 
//       search,
//       fromDate,
//       toDate
//     } = req.query;

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Build filter object
//     const filter = { isActive: true };
    
//     // Apply user filtering
//     if (!isAdmin) {
//       filter.user = userId;
//     } else if (req.query.userId) {
//       filter.user = req.query.userId;
//     }

//     if (status) filter.status = status;
//     if (bookingType) filter.bookingType = bookingType;
    
//     // Date range filter
//     if (fromDate || toDate) {
//       filter.checkInDate = {};
//       if (fromDate) filter.checkInDate.$gte = new Date(fromDate);
//       if (toDate) filter.checkInDate.$lte = new Date(toDate);
//     }
    
//     if (search) {
//       filter.$or = [
//         { bookingReference: { $regex: search, $options: 'i' } },
//         { groupName: { $regex: search, $options: 'i' } }
//       ];
//     }

//     // Pagination
//     const pageNum = parseInt(page);
//     const limitNum = parseInt(limit);
//     const skip = (pageNum - 1) * limitNum;

//     // Query with sort
//     const bookings = await Booking.find(filter)
//       .populate('room', 'roomNumber roomType price')
//       .populate('primaryGuest', 'firstName lastName mobileNumber')
//       .sort({ checkInDate: -1 })
//       .skip(skip)
//       .limit(limitNum);

//     // Get payment summaries for all bookings
//     const bookingsWithPayments = await Promise.all(
//       bookings.map(async (booking) => {
//         const paymentSummary = await booking.getPaymentSummary(userId);
//         const paymentStatus = await booking.calculatePaymentStatus(userId);
//         return {
//           ...booking.toObject(),
//           paymentSummary,
//           paymentStatus
//         };
//       })
//     );

//     const totalBookings = await Booking.countDocuments(filter);
//     const totalPages = Math.ceil(totalBookings / limitNum);

//     res.status(200).json({
//       success: true,
//       data: {
//         bookings: bookingsWithPayments,
//         pagination: {
//           currentPage: pageNum,
//           totalPages,
//           totalBookings,
//           hasNext: pageNum < totalPages,
//           hasPrev: pageNum > 1
//         }
//       }
//     });
//   } catch (error) {
//     console.error('Get all bookings error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching bookings'
//     });
//   }
// };

// // ==================== GET SINGLE BOOKING ====================
// exports.getSingleBooking = async (req, res) => {
//   try {
//     const bookingId = req.params.id;
    
//     // Validate the ID
//     if (!bookingId || bookingId === 'bookings') {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid booking ID. Please provide a valid booking ID.'
//       });
//     }
    
//     // Check if it's a valid MongoDB ObjectId
//     if (!mongoose.Types.ObjectId.isValid(bookingId)) {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid booking ID format. Booking ID must be a valid MongoDB ObjectId.'
//       });
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     // Use model's findByIdAndUser method WITH POPULATE
//     const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin)
//       .populate('room', 'roomNumber roomType price maxAdults maxChildren totalCapacity status')
//       .populate('primaryGuest', 'firstName lastName mobileNumber idType idNumber address')
//       .populate('guests', 'firstName lastName mobileNumber idType idNumber address createdAt');
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }
    
//     // Get payment details and payment summary
//     const payments = await Payment.findByBooking(bookingId, userId, isAdmin);
//     const paymentSummary = await booking.getPaymentSummary(userId);
//     const paymentStatus = await booking.calculatePaymentStatus(userId);
    
//     res.status(200).json({
//       success: true,
//       data: {
//         ...booking.toObject(),
//         payments,
//         paymentSummary,
//         paymentStatus
//       }
//     });
//   } catch (error) {
//     console.error('Get single booking error:', error);
    
//     if (error.name === 'CastError') {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid booking ID format'
//       });
//     }
    
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching booking'
//     });
//   }
// };

// // ==================== UPDATE BOOKING ====================
// exports.updateBooking = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const booking = await Booking.findByIdAndUser(
//       req.params.id,
//       userId,
//       isAdmin
//     );
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     // Validate total amount if being updated
//     const { totalAmount } = req.body;
    
//     if (totalAmount !== undefined) {
//       // Validate total amount is positive
//       if (totalAmount <= 0) {
//         return res.status(400).json({
//           success: false,
//           message: 'Total amount must be greater than 0'
//         });
//       }

//       // Check if total amount is less than already paid amount
//       const paymentSummary = await booking.getPaymentSummary(userId);
//       const netPaid = paymentSummary.totalPaid - paymentSummary.totalRefunded;
      
//       if (totalAmount < netPaid) {
//         return res.status(400).json({
//           success: false,
//           message: `Total amount cannot be less than net paid amount (Min: ${netPaid})`
//         });
//       }
//     }

//     // Check for overlapping bookings if dates are being changed
//     const { checkInDate, checkOutDate, room: newRoomId } = req.body;
    
//     if ((checkInDate || checkOutDate || newRoomId) && booking.status !== 'cancelled') {
//       const roomId = newRoomId || booking.room;
//       const newCheckIn = checkInDate ? new Date(checkInDate) : booking.checkInDate;
//       const newCheckOut = checkOutDate ? new Date(checkOutDate) : booking.checkOutDate;

//       const isAvailable = await Booking.checkRoomAvailability(
//         userId,
//         roomId,
//         newCheckIn,
//         newCheckOut,
//         booking._id,
//         isAdmin
//       );

//       if (!isAvailable) {
//         return res.status(409).json({
//           success: false,
//           message: 'Room is not available for the selected dates'
//         });
//       }

//       if (newRoomId && newRoomId.toString() !== booking.room.toString()) {
//         const newRoom = await Room.findByIdAndUser(newRoomId, userId, isAdmin);
//         if (!newRoom) {
//           return res.status(404).json({
//             success: false,
//             message: 'New room not found or access denied'
//           });
//         }
//       }
//     }

//     // Use safeUpdate method from model
//     const updatedBooking = await booking.safeUpdate(userId, req.body);
    
//     // Update room status based on booking status
//     if (updatedBooking.status === 'checked_in') {
//       await Room.findByIdAndUpdate(updatedBooking.room, { status: 'occupied' });
//     } else if (updatedBooking.status === 'checked_out') {
//       await Room.findByIdAndUpdate(updatedBooking.room, { status: 'cleaning' });
//     } else if (updatedBooking.status === 'cancelled') {
//       await Room.findByIdAndUpdate(updatedBooking.room, { status: 'available' });
//     }

//     // Get updated payment summary
//     const paymentSummary = await updatedBooking.getPaymentSummary(userId);

//     res.status(200).json({
//       success: true,
//       message: 'Booking updated successfully',
//       data: {
//         booking: updatedBooking,
//         paymentSummary
//       }
//     });
//   } catch (error) {
//     console.error('Update booking error:', error);
    
//     if (error.message.includes('Access denied')) {
//       return res.status(403).json({
//         success: false,
//         message: error.message
//       });
//     }
    
//     if (error.name === 'ValidationError') {
//       const messages = Object.values(error.errors).map(err => err.message);
//       return res.status(400).json({
//         success: false,
//         message: messages.join(', ')
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while updating booking'
//     });
//   }
// };

// // ==================== DELETE BOOKING ====================
// exports.deleteBooking = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const booking = await Booking.findByIdAndUser(
//       req.params.id,
//       userId,
//       isAdmin
//     );
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     // Use safeDelete method from model
//     await booking.safeDelete(userId);

//     // Update room status back to available
//     await Room.findByIdAndUpdate(booking.room, { status: 'available' });

//     // Soft delete associated guests
//     await Guest.updateMany(
//       { booking: booking._id },
//       { isActive: false }
//     );

//     res.status(200).json({
//       success: true,
//       message: 'Booking deleted successfully'
//     });
//   } catch (error) {
//     console.error('Delete booking error:', error);
    
//     if (error.message.includes('Access denied')) {
//       return res.status(403).json({
//         success: false,
//         message: error.message
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while deleting booking'
//     });
//   }
// };

// // ==================== MAKE PAYMENT ====================
// exports.makePayment = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const booking = await Booking.findByIdAndUser(
//       req.params.id,
//       userId,
//       isAdmin
//     );
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     const { 
//       amount, 
//       paymentType, 
//       paymentMethod, 
//       transactionId, 
//       notes 
//     } = req.body;

//     // Validate payment amount
//     if (!amount || amount <= 0) {
//       return res.status(400).json({
//         success: false,
//         message: 'Payment amount must be greater than 0'
//       });
//     }

//     // Check if payment would exceed total amount
//     const paymentSummary = await booking.getPaymentSummary(userId);
//     const netPaid = paymentSummary.totalPaid - paymentSummary.totalRefunded;
//     const remainingAmount = booking.totalAmount - netPaid;
    
//     if (amount > remainingAmount) {
//       return res.status(400).json({
//         success: false,
//         message: `Payment amount exceeds remaining balance. Max payment: ${remainingAmount}`
//       });
//     }

//     // Create payment using booking's method
//     const payment = await booking.makePayment(userId, {
//       amount,
//       paymentType: paymentType || 'advance',
//       paymentMethod: paymentMethod || 'cash',
//       transactionId,
//       notes: notes || `Payment for booking ${booking.bookingReference}`
//     });

//     // Get updated payment summary
//     const updatedPaymentSummary = await booking.getPaymentSummary(userId);
//     const paymentStatus = await booking.calculatePaymentStatus(userId);

//     res.status(201).json({
//       success: true,
//       message: 'Payment recorded successfully',
//       data: {
//         payment,
//         paymentSummary: updatedPaymentSummary,
//         paymentStatus
//       }
//     });
//   } catch (error) {
//     console.error('Make payment error:', error);
    
//     if (error.message.includes('Access denied')) {
//       return res.status(403).json({
//         success: false,
//         message: error.message
//       });
//     }

//     if (error.name === 'ValidationError') {
//       const messages = Object.values(error.errors).map(err => err.message);
//       return res.status(400).json({
//         success: false,
//         message: messages.join(', ')
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while recording payment'
//     });
//   }
// };

// // ==================== GET BOOKING PAYMENTS ====================
// exports.getBookingPayments = async (req, res) => {
//   try {
//     const bookingId = req.params.id;
    
//     if (!mongoose.Types.ObjectId.isValid(bookingId)) {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid booking ID format'
//       });
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     // Check if booking exists and user has access
//     const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     // Get all payments for this booking
//     const payments = await Payment.findByBooking(bookingId, userId, isAdmin);
//     const paymentSummary = await booking.getPaymentSummary(userId);
//     const paymentStatus = await booking.calculatePaymentStatus(userId);

//     res.status(200).json({
//       success: true,
//       data: {
//         bookingReference: booking.bookingReference,
//         totalAmount: booking.totalAmount,
//         payments,
//         paymentSummary,
//         paymentStatus
//       }
//     });
//   } catch (error) {
//     console.error('Get booking payments error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching booking payments'
//     });
//   }
// };

// // ==================== REFUND PAYMENT ====================
// exports.refundPayment = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const { paymentId } = req.params;
//     const { amount, notes } = req.body;

//     // Get payment
//     const payment = await Payment.findByIdAndUser(paymentId, userId, isAdmin);
//     if (!payment) {
//       return res.status(404).json({
//         success: false,
//         message: 'Payment not found or access denied'
//       });
//     }

//     // Check if payment belongs to a booking
//     if (!payment.booking) {
//       return res.status(400).json({
//         success: false,
//         message: 'Cannot refund a payment without associated booking'
//       });
//     }

//     // Validate refund amount
//     const refundAmount = amount || payment.amount;
//     if (refundAmount > payment.amount) {
//       return res.status(400).json({
//         success: false,
//         message: `Refund amount cannot exceed original payment amount (Max: ${payment.amount})`
//       });
//     }

//     // Process refund
//     const refundPayment = await payment.markAsRefunded(userId, refundAmount, notes);

//     // Get updated payment summary for the booking
//     const booking = await Booking.findById(payment.booking);
//     const paymentSummary = await booking.getPaymentSummary(userId);
//     const paymentStatus = await booking.calculatePaymentStatus(userId);

//     res.status(201).json({
//       success: true,
//       message: 'Refund processed successfully',
//       data: {
//         refund: refundPayment,
//         originalPayment: payment,
//         paymentSummary,
//         paymentStatus
//       }
//     });
//   } catch (error) {
//     console.error('Refund payment error:', error);
    
//     if (error.message.includes('Access denied')) {
//       return res.status(403).json({
//         success: false,
//         message: error.message
//       });
//     }

//     if (error.message.includes('already refunded')) {
//       return res.status(400).json({
//         success: false,
//         message: error.message
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while processing refund'
//     });
//   }
// };

// // ==================== CHECK-IN BOOKING ====================
// exports.checkInBooking = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const booking = await Booking.findByIdAndUser(
//       req.params.id,
//       userId,
//       isAdmin
//     );
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     // Use checkIn method from model
//     await booking.checkIn(userId);

//     res.status(200).json({
//       success: true,
//       message: 'Booking checked in successfully',
//       data: booking
//     });
//   } catch (error) {
//     console.error('Check-in booking error:', error);
    
//     if (error.message.includes('Access denied')) {
//       return res.status(403).json({
//         success: false,
//         message: error.message
//       });
//     }

//     if (error.message.includes('already checked in') || 
//         error.message.includes('cannot check in')) {
//       return res.status(400).json({
//         success: false,
//         message: error.message
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error during check-in'
//     });
//   }
// };

// // ==================== CHECK-OUT BOOKING ====================
// exports.checkOutBooking = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const booking = await Booking.findByIdAndUser(
//       req.params.id,
//       userId,
//       isAdmin
//     );
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     // Use checkOut method from model
//     await booking.checkOut(userId);

//     res.status(200).json({
//       success: true,
//       message: 'Booking checked out successfully',
//       data: booking
//     });
//   } catch (error) {
//     console.error('Check-out booking error:', error);
    
//     if (error.message.includes('Access denied')) {
//       return res.status(403).json({
//         success: false,
//         message: error.message
//       });
//     }

//     if (error.message.includes('already checked out') || 
//         error.message.includes('cannot check out')) {
//       return res.status(400).json({
//         success: false,
//         message: error.message
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error during check-out'
//     });
//   }
// };

// // ==================== GET BOOKING STATISTICS ====================
// exports.getBookingStats = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Use model's aggregation methods
//     const bookingStats = await Booking.getBookingStats(userId, isAdmin);

//     // Get active bookings count
//     const activeBookings = await Booking.countByUser(userId, {
//       status: { $in: ['confirmed', 'checked_in'] },
//       checkInDate: { $lte: new Date() },
//       checkOutDate: { $gte: new Date() }
//     }, isAdmin);

//     // Calculate summary
//     const totalRevenue = bookingStats.reduce((sum, stat) => sum + stat.totalRevenue, 0);
//     const totalPaid = bookingStats.reduce((sum, stat) => sum + stat.totalPaid, 0);

//     // Format stats
//     const formattedStats = {
//       summary: {
//         totalBookings: bookingStats.reduce((sum, stat) => sum + stat.count, 0),
//         activeBookings,
//         totalRevenue,
//         totalPaid,
//         pendingAmount: totalRevenue - totalPaid,
//         collectionRate: totalRevenue > 0 ? ((totalPaid / totalRevenue) * 100).toFixed(2) : 0
//       },
//       statusBreakdown: bookingStats.reduce((acc, stat) => {
//         acc[stat.status] = {
//           count: stat.count,
//           totalRevenue: stat.totalRevenue,
//           totalPaid: stat.totalPaid,
//           remainingAmount: stat.remainingAmount,
//           avgAmount: stat.avgAmount
//         };
//         return acc;
//       }, {})
//     };

//     res.status(200).json({
//       success: true,
//       data: formattedStats
//     });
//   } catch (error) {
//     console.error('Get booking stats error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching booking statistics'
//     });
//   }
// };

// // ==================== GET TODAY'S ACTIVITIES ====================
// exports.getTodaysActivities = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     const today = new Date();
//     today.setHours(0, 0, 0, 0);
//     const tomorrow = new Date(today);
//     tomorrow.setDate(tomorrow.getDate() + 1);

//     // Use model's static methods
//     const todaysCheckIns = await Booking.findByUser(userId, {
//       checkInDate: { $gte: today, $lt: tomorrow }
//     }, isAdmin);

//     const todaysCheckOuts = await Booking.findByUser(userId, {
//       checkOutDate: { $gte: today, $lt: tomorrow }
//     }, isAdmin);

//     res.status(200).json({
//       success: true,
//       data: {
//         todaysCheckIns,
//         todaysCheckOuts,
//         checkInCount: todaysCheckIns.length,
//         checkOutCount: todaysCheckOuts.length
//       }
//     });
//   } catch (error) {
//     console.error('Get todays activities error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching todays activities'
//     });
//   }
// };

// // ==================== SEARCH BOOKINGS ====================
// exports.searchBookings = async (req, res) => {
//   try {
//     const { query } = req.query;

//     if (!query || query.length < 2) {
//       return res.status(400).json({
//         success: false,
//         message: 'Search query must be at least 2 characters long'
//       });
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Use model's searchBookings method
//     const bookings = await Booking.searchBookings(userId, query, isAdmin);

//     res.status(200).json({
//       success: true,
//       data: {
//         bookings,
//         count: bookings.length
//       }
//     });
//   } catch (error) {
//     console.error('Search bookings error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while searching bookings'
//     });
//   }
// };

// // ==================== GET DAILY INCOME ====================
// exports.getDailyIncome = async (req, res) => {
//   try {
//     const { date } = req.query;
    
//     if (!date) {
//       return res.status(400).json({
//         success: false,
//         message: 'Date is required (format: YYYY-MM-DD)'
//       });
//     }

//     const startDate = new Date(date);
//     startDate.setHours(0, 0, 0, 0);
    
//     const endDate = new Date(date);
//     endDate.setHours(23, 59, 59, 999);

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Get bookings for the day
//     const dailyBookings = await Booking.find({
//       user: userId,
//       isActive: true,
//       status: { $in: ['confirmed', 'checked_in', 'checked_out'] },
//       $or: [
//         {
//           checkInDate: { $lte: endDate },
//           checkOutDate: { $gte: startDate }
//         },
//         {
//           createdAt: { $gte: startDate, $lte: endDate }
//         }
//       ]
//     })
//     .populate('room', 'roomNumber roomType')
//     .populate('primaryGuest', 'firstName lastName');

//     // Get payments for the day
//     const dailyPayments = await Payment.find({
//       user: userId,
//       isActive: true,
//       status: 'completed',
//       paymentDate: { $gte: startDate, $lte: endDate },
//       paymentType: { $ne: 'refund' }
//     });

//     // Calculate totals
//     const totalPayments = dailyPayments.reduce((sum, payment) => sum + payment.amount, 0);
    
//     // Get refunds for the day
//     const dailyRefunds = await Payment.find({
//       user: userId,
//       isActive: true,
//       status: 'completed',
//       paymentDate: { $gte: startDate, $lte: endDate },
//       paymentType: 'refund'
//     });

//     const totalRefunds = dailyRefunds.reduce((sum, refund) => sum + refund.amount, 0);
//     const netIncome = totalPayments - totalRefunds;

//     res.status(200).json({
//       success: true,
//       data: {
//         date: date,
//         summary: {
//           totalPayments: totalPayments,
//           totalRefunds: totalRefunds,
//           netIncome: netIncome,
//           totalBookings: dailyBookings.length,
//           transactionCount: dailyPayments.length + dailyRefunds.length
//         },
//         payments: dailyPayments,
//         refunds: dailyRefunds,
//         bookings: dailyBookings
//       }
//     });
//   } catch (error) {
//     console.error('Get daily income error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching daily income'
//     });
//   }
// };

// // ==================== GET INCOME BY DATE RANGE ====================
// exports.getIncomeByDateRange = async (req, res) => {
//   try {
//     const { startDate, endDate } = req.query;
    
//     if (!startDate || !endDate) {
//       return res.status(400).json({
//         success: false,
//         message: 'Start date and end date are required (format: YYYY-MM-DD)'
//       });
//     }

//     const start = new Date(startDate);
//     start.setHours(0, 0, 0, 0);
    
//     const end = new Date(endDate);
//     end.setHours(23, 59, 59, 999);

//     if (start > end) {
//       return res.status(400).json({
//         success: false,
//         message: 'Start date cannot be after end date'
//       });
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Get bookings in date range
//     const bookings = await Booking.find({
//       user: userId,
//       isActive: true,
//       status: { $in: ['confirmed', 'checked_in', 'checked_out'] },
//       $or: [
//         {
//           checkInDate: { $lte: end },
//           checkOutDate: { $gte: start }
//         },
//         {
//           createdAt: { $gte: start, $lte: end }
//         }
//       ]
//     });

//     // Get payments in date range
//     const payments = await Payment.find({
//       user: userId,
//       isActive: true,
//       status: 'completed',
//       paymentDate: { $gte: start, $lte: end },
//       paymentType: { $ne: 'refund' }
//     });

//     const totalPayments = payments.reduce((sum, payment) => sum + payment.amount, 0);
    
//     // Get refunds in date range
//     const refunds = await Payment.find({
//       user: userId,
//       isActive: true,
//       status: 'completed',
//       paymentDate: { $gte: start, $lte: end },
//       paymentType: 'refund'
//     });

//     const totalRefunds = refunds.reduce((sum, refund) => sum + refund.amount, 0);
//     const netIncome = totalPayments - totalRefunds;

//     res.status(200).json({
//       success: true,
//       data: {
//         dateRange: {
//           startDate: startDate,
//           endDate: endDate,
//           totalDays: Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1
//         },
//         summary: {
//           totalPayments: totalPayments,
//           totalRefunds: totalRefunds,
//           netIncome: netIncome,
//           totalBookings: bookings.length,
//           transactionCount: payments.length + refunds.length
//         }
//       }
//     });
//   } catch (error) {
//     console.error('Get income by date range error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching income by date range'
//     });
//   }
// };

// // ==================== GET MONTHLY INCOME ====================
// exports.getMonthlyIncome = async (req, res) => {
//   try {
//     const { year, month } = req.query;
//     const currentYear = year || new Date().getFullYear();
//     const currentMonth = month || new Date().getMonth() + 1;

//     const startDate = new Date(currentYear, currentMonth - 1, 1);
//     const endDate = new Date(currentYear, currentMonth, 0, 23, 59, 59, 999);

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Get bookings for the month
//     const bookings = await Booking.find({
//       user: userId,
//       isActive: true,
//       status: { $in: ['confirmed', 'checked_in', 'checked_out'] },
//       $or: [
//         {
//           checkInDate: { $lte: endDate },
//           checkOutDate: { $gte: startDate }
//         },
//         {
//           createdAt: { $gte: startDate, $lte: endDate }
//         }
//       ]
//     });

//     // Get payments for the month
//     const payments = await Payment.find({
//       user: userId,
//       isActive: true,
//       status: 'completed',
//       paymentDate: { $gte: startDate, $lte: endDate },
//       paymentType: { $ne: 'refund' }
//     });

//     const totalPayments = payments.reduce((sum, payment) => sum + payment.amount, 0);
    
//     // Get refunds for the month
//     const refunds = await Payment.find({
//       user: userId,
//       isActive: true,
//       status: 'completed',
//       paymentDate: { $gte: startDate, $lte: endDate },
//       paymentType: 'refund'
//     });

//     const totalRefunds = refunds.reduce((sum, refund) => sum + refund.amount, 0);
//     const netIncome = totalPayments - totalRefunds;

//     res.status(200).json({
//       success: true,
//       data: {
//         period: {
//           year: currentYear,
//           month: currentMonth,
//           monthName: new Date(currentYear, currentMonth - 1).toLocaleString('default', { month: 'long' })
//         },
//         summary: {
//           totalPayments: totalPayments,
//           totalRefunds: totalRefunds,
//           netIncome: netIncome,
//           totalBookings: bookings.length,
//           transactionCount: payments.length + refunds.length
//         }
//       }
//     });
//   } catch (error) {
//     console.error('Get monthly income error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching monthly income'
//     });
//   }
// };

// // ==================== GET BOOKING DASHBOARD ====================
// exports.getBookingDashboard = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Use model's getBookingDashboard method
//     const dashboardData = await Booking.getBookingDashboard(userId, isAdmin);
    
//     if (!dashboardData || dashboardData.length === 0) {
//       return res.status(200).json({
//         success: true,
//         data: {
//           totalBookings: 0,
//           activeBookings: 0,
//           statusCounts: {},
//           revenue: {
//             totalRevenue: 0,
//             totalPaid: 0,
//             avgBookingValue: 0,
//             bookingCount: 0
//           },
//           recentBookings: []
//         }
//       });
//     }

//     const dashboard = dashboardData[0];
    
//     // Parse dashboard data
//     const statusCounts = dashboard.statusCounts.reduce((acc, item) => {
//       acc[item._id] = item.count;
//       return acc;
//     }, {});

//     const revenueStats = dashboard.revenueStats[0] || {};
//     const recentBookings = dashboard.recentBookings || [];

//     // Calculate active bookings
//     const activeBookings = (statusCounts.confirmed || 0) + (statusCounts.checked_in || 0);

//     res.status(200).json({
//       success: true,
//       data: {
//         totalBookings: revenueStats.bookingCount || 0,
//         activeBookings,
//         statusCounts,
//         revenue: {
//           totalRevenue: revenueStats.totalRevenue || 0,
//           totalPaid: revenueStats.totalPaid || 0,
//           avgBookingValue: revenueStats.avgBookingValue ? parseFloat(revenueStats.avgBookingValue.toFixed(2)) : 0,
//           bookingCount: revenueStats.bookingCount || 0
//         },
//         recentBookings
//       }
//     });
//   } catch (error) {
//     console.error('Get booking dashboard error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching booking dashboard'
//     });
//   }
// };

// // ==================== GET UPCOMING BOOKINGS ====================
// exports.getUpcomingBookings = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Use model's getUpcomingBookings method
//     const upcomingBookings = await Booking.getUpcomingBookings(userId, {}, isAdmin);

//     // Add payment status to each booking
//     const upcomingBookingsWithPayments = await Promise.all(
//       upcomingBookings.map(async (booking) => {
//         const paymentSummary = await booking.getPaymentSummary(userId);
//         const paymentStatus = await booking.calculatePaymentStatus(userId);
//         return {
//           ...booking.toObject(),
//           paymentSummary,
//           paymentStatus
//         };
//       })
//     );

//     res.status(200).json({
//       success: true,
//       data: {
//         upcomingBookings: upcomingBookingsWithPayments,
//         count: upcomingBookingsWithPayments.length
//       }
//     });
//   } catch (error) {
//     console.error('Get upcoming bookings error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching upcoming bookings'
//     });
//   }
// };

// // ==================== GET CURRENT BOOKINGS ====================
// exports.getCurrentBookings = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Use model's getCurrentBookings method
//     const currentBookings = await Booking.getCurrentBookings(userId, {}, isAdmin);

//     // Add payment status to each booking
//     const currentBookingsWithPayments = await Promise.all(
//       currentBookings.map(async (booking) => {
//         const paymentSummary = await booking.getPaymentSummary(userId);
//         const paymentStatus = await booking.calculatePaymentStatus(userId);
//         return {
//           ...booking.toObject(),
//           paymentSummary,
//           paymentStatus
//         };
//       })
//     );

//     res.status(200).json({
//       success: true,
//       data: {
//         currentBookings: currentBookingsWithPayments,
//         count: currentBookingsWithPayments.length
//       }
//     });
//   } catch (error) {
//     console.error('Get current bookings error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching current bookings'
//     });
//   }
// };

// // ==================== GET BOOKINGS BY STATUS ====================
// exports.getBookingsByStatus = async (req, res) => {
//   try {
//     const { status } = req.params;

//     if (!['confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'].includes(status)) {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid status. Must be: confirmed, checked_in, checked_out, cancelled, or no_show'
//       });
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Use model's getBookingsByStatus method
//     const bookings = await Booking.getBookingsByStatus(userId, status, isAdmin);

//     // Add payment status to each booking
//     const bookingsWithPayments = await Promise.all(
//       bookings.map(async (booking) => {
//         const paymentSummary = await booking.getPaymentSummary(userId);
//         const paymentStatus = await booking.calculatePaymentStatus(userId);
//         return {
//           ...booking.toObject(),
//           paymentSummary,
//           paymentStatus
//         };
//       })
//     );

//     res.status(200).json({
//       success: true,
//       data: {
//         status,
//         bookings: bookingsWithPayments,
//         count: bookingsWithPayments.length
//       }
//     });
//   } catch (error) {
//     console.error('Get bookings by status error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching bookings by status'
//     });
//   }
// };

// // ==================== GET ROOM BOOKINGS ====================
// exports.getRoomBookings = async (req, res) => {
//   try {
//     const { roomId } = req.params;

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Use model's getRoomBookings method
//     const roomBookings = await Booking.getRoomBookings(userId, roomId, {}, isAdmin);

//     res.status(200).json({
//       success: true,
//       data: {
//         roomId,
//         bookings: roomBookings,
//         count: roomBookings.length
//       }
//     });
//   } catch (error) {
//     console.error('Get room bookings error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching room bookings'
//     });
//   }
// };

// // ==================== BULK UPDATE BOOKINGS ====================
// exports.bulkUpdateBookings = async (req, res) => {
//   try {
//     const { bookingIds, status } = req.body;

//     if (!bookingIds || !Array.isArray(bookingIds) || bookingIds.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: 'Booking IDs array is required'
//       });
//     }

//     if (!status) {
//       return res.status(400).json({
//         success: false,
//         message: 'Status is required'
//       });
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     const result = await Booking.updateByUser(
//       userId,
//       { _id: { $in: bookingIds } },
//       { status: status },
//       isAdmin
//     );

//     res.status(200).json({
//       success: true,
//       message: `Status updated for ${result.modifiedCount} bookings`,
//       data: {
//         matchedCount: result.matchedCount,
//         modifiedCount: result.modifiedCount
//       }
//     });
//   } catch (error) {
//     console.error('Bulk update bookings error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while bulk updating bookings'
//     });
//   }
// };

// // ==================== BULK DELETE BOOKINGS ====================
// exports.bulkDeleteBookings = async (req, res) => {
//   try {
//     const { bookingIds } = req.body;

//     if (!bookingIds || !Array.isArray(bookingIds) || bookingIds.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: 'Booking IDs array is required'
//       });
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     const result = await Booking.deleteByUser(
//       userId,
//       { _id: { $in: bookingIds } },
//       isAdmin
//     );

//     res.status(200).json({
//       success: true,
//       message: `Deleted ${result.modifiedCount} bookings`,
//       data: {
//         matchedCount: result.matchedCount,
//         modifiedCount: result.modifiedCount
//       }
//     });
//   } catch (error) {
//     console.error('Bulk delete bookings error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while bulk deleting bookings'
//     });
//   }
// };

// // ==================== GET PAYMENT STATISTICS ====================
// exports.getPaymentStats = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Get payment statistics by payment method
//     const paymentMethodStats = await Payment.aggregate([
//       {
//         $match: {
//           user: mongoose.Types.ObjectId.createFromHexString(userId),
//           isActive: true,
//           status: 'completed'
//         }
//       },
//       {
//         $group: {
//           _id: '$paymentMethod',
//           count: { $sum: 1 },
//           totalAmount: { $sum: '$amount' },
//           avgAmount: { $avg: '$amount' }
//         }
//       },
//       {
//         $project: {
//           paymentMethod: '$_id',
//           count: 1,
//           totalAmount: 1,
//           avgAmount: { $round: ['$avgAmount', 2] },
//           _id: 0
//         }
//       },
//       { $sort: { totalAmount: -1 } }
//     ]);

//     // Get payment type statistics
//     const paymentTypeStats = await Payment.aggregate([
//       {
//         $match: {
//           user: mongoose.Types.ObjectId.createFromHexString(userId),
//           isActive: true,
//           status: 'completed'
//         }
//       },
//       {
//         $group: {
//           _id: '$paymentType',
//           count: { $sum: 1 },
//           totalAmount: { $sum: '$amount' }
//         }
//       },
//       {
//         $project: {
//           paymentType: '$_id',
//           count: 1,
//           totalAmount: 1,
//           _id: 0
//         }
//       },
//       { $sort: { totalAmount: -1 } }
//     ]);

//     res.status(200).json({
//       success: true,
//       data: {
//         paymentMethodStats,
//         paymentTypeStats
//       }
//     });
//   } catch (error) {
//     console.error('Get payment stats error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching payment statistics'
//     });
//   }
// };