// const Guest = require('../models/Guest');
// const Booking = require('../models/Booking');
// const Room = require('../models/Room');
// const mongoose = require('mongoose');

// // Create new guest
// exports.createGuest = async (req, res) => {
//   try {
//     const {
//       firstName,
//       lastName,
//       mobileNumber,
//       idType,
//       idNumber,
//       address,
//       booking,
//       room
//     } = req.body;

//     // Verify booking exists and belongs to user
//     const bookingExists = await Booking.findOne({
//       _id: booking,
//       user: req.user.id,
//       isActive: true
//     });

//     if (!bookingExists) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     // Verify room exists and belongs to user
//     const roomExists = await Room.findOne({
//       _id: room,
//       user: req.user.id,
//       isActive: true
//     });

//     if (!roomExists) {
//       return res.status(404).json({
//         success: false,
//         message: 'Room not found or access denied'
//       });
//     }

//     // Create guest
//     const guest = await Guest.create({
//       firstName: firstName.trim(),
//       lastName: lastName.trim(),
//       mobileNumber,
//       idType,
//       idNumber: idNumber.trim().toUpperCase(),
//       address,
//       booking,
//       room,
//       user: req.user.id
//     });

//     // Add guest to booking's guests array
//     await Booking.findByIdAndUpdate(
//       booking,
//       { $push: { guests: guest._id } }
//     );

//     // Populate the response
//     const populatedGuest = await Guest.findById(guest._id)
//       .populate('booking')
//       .populate('room', 'roomNumber roomType price');

//     res.status(201).json({
//       success: true,
//       message: 'Guest created successfully',
//       data: populatedGuest
//     });
//   } catch (error) {
//     console.error('Create guest error:', error);
    
//     if (error.code === 11000) {
//       return res.status(409).json({
//         success: false,
//         message: 'Guest with this mobile number already exists'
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
//       message: 'Internal server error while creating guest'
//     });
//   }
// };

// // Get all guests for user
// exports.getAllGuests = async (req, res) => {
//   try {
//     const { 
//       page = 1, 
//       limit = 10, 
//       search,
//       booking,
//       room
//     } = req.query;

//     // Build filter object (auto-filter middleware will add user and isActive)
//     const filter = {};
    
//     if (booking) filter.booking = booking;
//     if (room) filter.room = room;
    
//     if (search) {
//       filter.$or = [
//         { firstName: { $regex: search, $options: 'i' } },
//         { lastName: { $regex: search, $options: 'i' } },
//         { mobileNumber: { $regex: search, $options: 'i' } },
//         { idNumber: { $regex: search, $options: 'i' } }
//       ];
//     }

//     // Pagination
//     const pageNum = parseInt(page);
//     const limitNum = parseInt(limit);
//     const skip = (pageNum - 1) * limitNum;

//     const guests = await Guest.find(filter)
//       .populate('booking')
//       .populate('room', 'roomNumber roomType price')
//       .sort({ createdAt: -1 })
//       .skip(skip)
//       .limit(limitNum);

//     const totalGuests = await Guest.countDocuments(filter);
//     const totalPages = Math.ceil(totalGuests / limitNum);

//     res.status(200).json({
//       success: true,
//       data: {
//         guests,
//         pagination: {
//           currentPage: pageNum,
//           totalPages,
//           totalGuests,
//           hasNext: pageNum < totalPages,
//           hasPrev: pageNum > 1
//         }
//       }
//     });
//   } catch (error) {
//     console.error('Get all guests error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching guests'
//     });
//   }
// };

// // Get single guest
// exports.getSingleGuest = async (req, res) => {
//   try {
//     // Guest is already attached to req by ensureGuestOwnership middleware
//     const guest = req.guest;
    
//     // Populate the guest data
//     const populatedGuest = await Guest.findById(guest._id)
//       .populate('booking')
//       .populate('room', 'roomNumber roomType price amenities');

//     res.status(200).json({
//       success: true,
//       data: populatedGuest
//     });
//   } catch (error) {
//     console.error('Get single guest error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching guest'
//     });
//   }
// };

// // Update guest
// exports.updateGuest = async (req, res) => {
//   try {
//     const {
//       firstName,
//       lastName,
//       mobileNumber,
//       idType,
//       idNumber,
//       address
//     } = req.body;

//     // Guest is already attached to req by ensureGuestOwnership middleware
//     const guest = req.guest;

//     // Check if mobile number is being changed and if it already exists
//     if (mobileNumber && mobileNumber !== guest.mobileNumber) {
//       const existingGuest = await Guest.findOne({ 
//         user: req.user.id, 
//         mobileNumber,
//         _id: { $ne: guest._id }
//       });

//       if (existingGuest) {
//         return res.status(409).json({
//           success: false,
//           message: 'Guest with this mobile number already exists'
//         });
//       }
//     }

//     // Update fields
//     if (firstName) guest.firstName = firstName.trim();
//     if (lastName) guest.lastName = lastName.trim();
//     if (mobileNumber) guest.mobileNumber = mobileNumber;
//     if (idType) guest.idType = idType;
//     if (idNumber) guest.idNumber = idNumber.trim().toUpperCase();
//     if (address) guest.address = address;

//     await guest.save();

//     // Populate the response
//     const populatedGuest = await Guest.findById(guest._id)
//       .populate('booking')
//       .populate('room', 'roomNumber roomType price');

//     res.status(200).json({
//       success: true,
//       message: 'Guest updated successfully',
//       data: populatedGuest
//     });
//   } catch (error) {
//     console.error('Update guest error:', error);
    
//     if (error.code === 11000) {
//       return res.status(409).json({
//         success: false,
//         message: 'Guest with this mobile number already exists'
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while updating guest'
//     });
//   }
// };

// // Delete guest (soft delete)
// exports.deleteGuest = async (req, res) => {
//   try {
//     // Guest is already attached to req by ensureGuestOwnership middleware
//     const guest = req.guest;

//     // Remove guest from booking's guests array
//     await Booking.findByIdAndUpdate(
//       guest.booking,
//       { $pull: { guests: guest._id } }
//     );

//     // Soft delete guest
//     guest.isActive = false;
//     await guest.save();

//     res.status(200).json({
//       success: true,
//       message: 'Guest deleted successfully'
//     });
//   } catch (error) {
//     console.error('Delete guest error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while deleting guest'
//     });
//   }
// };

// // Get guests by booking
// exports.getGuestsByBooking = async (req, res) => {
//   try {
//     const { bookingId } = req.params;

//     // Verify booking belongs to user
//     const booking = await Booking.findOne({
//       _id: bookingId,
//       user: req.user.id,
//       isActive: true
//     });

//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     // Auto-filter middleware will automatically add user filter
//     const guests = await Guest.find({
//       booking: bookingId
//     })
//     .populate('room', 'roomNumber roomType price')
//     .sort({ createdAt: 1 });

//     res.status(200).json({
//       success: true,
//       data: {
//         booking: booking.bookingReference,
//         guests,
//         count: guests.length
//       }
//     });
//   } catch (error) {
//     console.error('Get guests by booking error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching guests by booking'
//     });
//   }
// };

// // Get guests by room
// exports.getGuestsByRoom = async (req, res) => {
//   try {
//     const { roomId } = req.params;

//     // Verify room belongs to user
//     const room = await Room.findOne({
//       _id: roomId,
//       user: req.user.id,
//       isActive: true
//     });

//     if (!room) {
//       return res.status(404).json({
//         success: false,
//         message: 'Room not found or access denied'
//       });
//     }

//     // Auto-filter middleware will automatically add user filter
//     const guests = await Guest.find({
//       room: roomId
//     })
//     .populate('booking')
//     .populate('room', 'roomNumber roomType price')
//     .sort({ createdAt: 1 });

//     res.status(200).json({
//       success: true,
//       data: {
//         room: room.roomNumber,
//         guests,
//         count: guests.length
//       }
//     });
//   } catch (error) {
//     console.error('Get guests by room error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching guests by room'
//     });
//   }
// };

// // Get guest statistics
// exports.getGuestStats = async (req, res) => {
//   try {
//     const userObjectId = new mongoose.Types.ObjectId(req.user.id);

//     const guestStats = await Guest.aggregate([
//       { 
//         $match: { 
//           user: userObjectId,
//           isActive: true 
//         } 
//       },
//       {
//         $lookup: {
//           from: 'bookings',
//           localField: 'booking',
//           foreignField: '_id',
//           as: 'bookingInfo'
//         }
//       },
//       {
//         $unwind: '$bookingInfo'
//       },
//       {
//         $group: {
//           _id: '$bookingInfo.status',
//           count: { $sum: 1 }
//         }
//       }
//     ]);

//     // Auto-filter middleware will automatically add user filter
//     const totalGuests = await Guest.countDocuments({ 
//       isActive: true 
//     });

//     const formattedStats = {
//       summary: {
//         totalGuests
//       },
//       statusBreakdown: guestStats.reduce((acc, stat) => {
//         acc[stat._id] = {
//           count: stat.count
//         };
//         return acc;
//       }, {})
//     };

//     res.status(200).json({
//       success: true,
//       data: formattedStats
//     });
//   } catch (error) {
//     console.error('Get guest stats error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while fetching guest statistics'
//     });
//   }
// };

// // Search guests
// exports.searchGuests = async (req, res) => {
//   try {
//     const { query } = req.query;

//     if (!query || query.length < 2) {
//       return res.status(400).json({
//         success: false,
//         message: 'Search query must be at least 2 characters long'
//       });
//     }

//     // Auto-filter middleware will automatically add user filter
//     const guests = await Guest.find({
//       $or: [
//         { firstName: { $regex: query, $options: 'i' } },
//         { lastName: { $regex: query, $options: 'i' } },
//         { mobileNumber: { $regex: query, $options: 'i' } },
//         { idNumber: { $regex: query, $options: 'i' } },
//         { 'address.city': { $regex: query, $options: 'i' } }
//       ]
//     })
//     .populate('booking')
//     .populate('room', 'roomNumber roomType price')
//     .limit(20);

//     res.status(200).json({
//       success: true,
//       data: {
//         guests,
//         count: guests.length
//       }
//     });
//   } catch (error) {
//     console.error('Search guests error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while searching guests'
//     });
//   }
// };










const Guest = require('../models/Guest');
const Booking = require('../models/Booking');
const Room = require('../models/Room');


// Helper function to parse DD-MM-YYYY format
function parseDDMMYYYY(dateString) {
  if (!dateString) {
    return null;
  }
  
  try {
    // Split the date string
    const parts = dateString.split('-');
    
    // Check if we have exactly 3 parts
    if (parts.length !== 3) {
      throw new Error(`Invalid date format: ${dateString}. Use DD-MM-YYYY format`);
    }
    
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);
    
    // Validate parts are numbers
    if (isNaN(day) || isNaN(month) || isNaN(year)) {
      throw new Error(`Invalid date format: ${dateString}. Use DD-MM-YYYY format with numbers`);
    }
    
    // Validate ranges
    if (day < 1 || day > 31) {
      throw new Error(`Invalid day: ${day}. Day must be between 1-31`);
    }
    
    if (month < 1 || month > 12) {
      throw new Error(`Invalid month: ${month}. Month must be between 1-12`);
    }
    
    if (year < 1900 || year > 2100) {
      throw new Error(`Invalid year: ${year}. Year must be between 1900-2100`);
    }
    
    // Create date object (month is 0-indexed in JavaScript)
    const date = new Date(year, month - 1, day);
    
    // Validate the date
    if (isNaN(date.getTime())) {
      throw new Error(`Invalid date: ${dateString}`);
    }
    
    // Additional validation: check if the date components match
    if (date.getDate() !== day || date.getMonth() + 1 !== month || date.getFullYear() !== year) {
      throw new Error(`Invalid date: ${dateString} (check for invalid dates like 31-02-2023)`);
    }
    
    return date;
  } catch (error) {
    // Re-throw the error with a clear message
    throw new Error(`Failed to parse date '${dateString}': ${error.message}`);
  }
}
// ==================== CREATE GUEST ====================
exports.createGuest = async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      mobileNumber,
      idType,
      idNumber,
      address,
      booking,
      room,
      email,
      gender,
      dateOfBirth,
      nationality,
      checkInDate,
      checkOutDate,
      specialRequests,
      emergencyContact
    } = req.body;

    // Determine if admin and which user to query
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Verify booking exists using Booking model methods
    const bookingExists = isAdmin && req.query.userId 
      ? await Booking.findById(booking)
      : await Booking.findOne({ _id: booking, user: userId, isActive: true });

    if (!bookingExists) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or access denied'
      });
    }

    // Verify room exists using Room model methods
    const roomExists = isAdmin && req.query.userId
      ? await Room.findById(room)
      : await Room.findOne({ _id: room, user: userId, isActive: true });

    if (!roomExists) {
      return res.status(404).json({
        success: false,
        message: 'Room not found or access denied'
      });
    }

    // Parse dates safely
    let parsedCheckIn, parsedCheckOut;
    
    if (checkInDate) {
      try {
        parsedCheckIn = parseDDMMYYYY(checkInDate);
      } catch (parseError) {
        return res.status(400).json({
          success: false,
          message: `Invalid check-in date format: ${checkInDate}. Please use DD-MM-YYYY format`
        });
      }
    } else {
      // Use booking's check-in date if not provided
      parsedCheckIn = bookingExists.checkInDate;
    }
    
    if (checkOutDate) {
      try {
        parsedCheckOut = parseDDMMYYYY(checkOutDate);
      } catch (parseError) {
        return res.status(400).json({
          success: false,
          message: `Invalid check-out date format: ${checkOutDate}. Please use DD-MM-YYYY format`
        });
      }
    } else {
      // Use booking's check-out date if not provided
      parsedCheckOut = bookingExists.checkOutDate;
    }

    // Validate dates are not null
    if (!parsedCheckIn) {
      return res.status(400).json({
        success: false,
        message: 'Check-in date is required'
      });
    }
    
    if (!parsedCheckOut) {
      return res.status(400).json({
        success: false,
        message: 'Check-out date is required'
      });
    }

    // Create guest with all fields
    const guestData = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      mobileNumber,
      idType,
      idNumber: idNumber.trim().toUpperCase(),
      address,
      booking,
      room,
      user: userId,
      email: email ? email.trim().toLowerCase() : undefined,
      gender,
      dateOfBirth,
      nationality: nationality || 'Indian',
      checkInDate: parsedCheckIn,
      checkOutDate: parsedCheckOut,
      specialRequests,
      emergencyContact
    };

    const guest = await Guest.create(guestData);

    // Add guest to booking's guests array (only if booking belongs to user)
    if (bookingExists.user.toString() === userId || isAdmin) {
      await Booking.findByIdAndUpdate(
        booking,
        { $push: { guests: guest._id } }
      );
    }

    // Get populated guest for response
    const populatedGuest = await Guest.findById(guest._id);

    res.status(201).json({
      success: true,
      message: 'Guest created successfully',
      data: populatedGuest
    });
  } catch (error) {
    console.error('Create guest error:', error);
    
    // Handle validation errors
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message).join(', ');
      
      return res.status(400).json({
        success: false,
        message: messages
      });
    }

    // // Handle duplicate key errors
    // if (error.code === 11000) {
    //   return res.status(409).json({
    //     success: false,
    //     message: 'Guest with this mobile number or ID already exists'
    //   });
    // }

    res.status(500).json({
      success: false,
      message: 'Internal server error while creating guest'
    });
  }
};
// ==================== GET ALL GUESTS ====================
exports.getAllGuests = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      search,
      booking,
      room,
      status,
      gender,
      nationality
    } = req.query;

    // Determine if admin and which user to query
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Build filter object
    const filter = {};
    if (booking) filter.booking = booking;
    if (room) filter.room = room;
    if (status) filter.status = status;
    if (gender) filter.gender = gender;
    if (nationality) filter.nationality = nationality;
    
    if (search) {
      // Use model's search method
      const guests = await Guest.searchGuests(userId, search, isAdmin);
      
      // Manual pagination for search results
      const pageNum = parseInt(page);
      const limitNum = parseInt(limit);
      const skip = (pageNum - 1) * limitNum;
      
      const paginatedGuests = guests.slice(skip, skip + limitNum);
      const totalGuests = guests.length;
      const totalPages = Math.ceil(totalGuests / limitNum);

      return res.status(200).json({
        success: true,
        data: {
          guests: paginatedGuests,
          pagination: {
            currentPage: pageNum,
            totalPages,
            totalGuests,
            hasNext: pageNum < totalPages,
            hasPrev: pageNum > 1
          }
        }
      });
    }

    // For non-search queries, use findByUser with pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const guests = await Guest.findByUser(userId, filter, isAdmin)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    const totalGuests = await Guest.countByUser(userId, filter, isAdmin);
    const totalPages = Math.ceil(totalGuests / limitNum);

    res.status(200).json({
      success: true,
      data: {
        guests,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalGuests,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });
  } catch (error) {
    console.error('Get all guests error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching guests'
    });
  }
};

// ==================== GET SINGLE GUEST ====================
exports.getSingleGuest = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const guest = await Guest.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!guest) {
      return res.status(404).json({
        success: false,
        message: 'Guest not found or access denied'
      });
    }
    
    res.status(200).json({
      success: true,
      data: guest
    });
  } catch (error) {
    console.error('Get single guest error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching guest'
    });
  }
};

// ==================== UPDATE GUEST ====================
exports.updateGuest = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const guest = await Guest.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!guest) {
      return res.status(404).json({
        success: false,
        message: 'Guest not found or access denied'
      });
    }

    // Use safeUpdate method from model (checks ownership)
    const updatedGuest = await guest.safeUpdate(userId, req.body);
    
    res.status(200).json({
      success: true,
      message: 'Guest updated successfully',
      data: updatedGuest
    });
  } catch (error) {
    console.error('Update guest error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }
    
    if (error.code === 11000 || error.name === 'ValidationError') {
      const message = error.name === 'ValidationError' 
        ? Object.values(error.errors).map(err => err.message).join(', ')
        : 'Guest with this mobile number or ID already exists';
      
      return res.status(409).json({
        success: false,
        message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while updating guest'
    });
  }
};

// ==================== DELETE GUEST ====================
exports.deleteGuest = async (req, res) => {
  try {
    const guestId = req.params.id;
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    console.log('🟡 [deleteGuest] Called for guest:', guestId);
    console.log('🟡 User ID:', userId, 'isAdmin:', isAdmin);
    console.log('🟡 Query userId:', req.query.userId);

    // Use model's findByIdAndUser method
    const guest = await Guest.findByIdAndUser(guestId, userId, isAdmin);
    
    if (!guest) {
      console.log('⚠️ Guest not found or access denied');
      console.log('⚠️ Looking for guest:', guestId, 'for user:', userId);
      return res.status(404).json({
        success: false,
        message: 'Guest not found or access denied'
      });
    }

    console.log('✅ Guest found:', guest.firstName, guest.lastName, 'User:', guest.user);

    // Remove guest from booking's guests array
    if (guest.booking) {
      console.log('🟡 Removing guest from booking:', guest.booking);
      await Booking.findByIdAndUpdate(
        guest.booking,
        { $pull: { guests: guest._id } }
      );
    }

    // Use safeDelete method from model (checks ownership)
    await guest.safeDelete(userId);

    console.log('✅ Guest deleted successfully');

    res.status(200).json({
      success: true,
      message: 'Guest deleted successfully'
    });
  } catch (error) {
    console.error('❌ Delete guest error:', error.message);
    console.error('❌ Error details:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while deleting guest'
    });
  }
};




// // ==================== DELETE GUEST ====================
// exports.deleteGuest = async (req, res) => {
//   try {
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const guest = await Guest.findByIdAndUser(
//       req.params.id,
//       userId,
//       isAdmin
//     );
    
//     if (!guest) {
//       return res.status(404).json({
//         success: false,
//         message: 'Guest not found or access denied'
//       });
//     }

//     // Remove guest from booking's guests array
//     if (guest.booking) {
//       await Booking.findByIdAndUpdate(
//         guest.booking,
//         { $pull: { guests: guest._id } }
//       );
//     }

//     // Use safeDelete method from model (checks ownership)
//     await guest.safeDelete(userId);

//     res.status(200).json({
//       success: true,
//       message: 'Guest deleted successfully'
//     });
//   } catch (error) {
//     console.error('Delete guest error:', error);
    
//     if (error.message.includes('Access denied')) {
//       return res.status(403).json({
//         success: false,
//         message: error.message
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Internal server error while deleting guest'
//     });
//   }
// };

// ==================== GET GUESTS BY BOOKING ====================
exports.getGuestsByBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Verify booking belongs to user using Booking model
    const booking = isAdmin && req.query.userId
      ? await Booking.findById(bookingId)
      : await Booking.findOne({ _id: bookingId, user: userId, isActive: true });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or access denied'
      });
    }

    // Use model's getGuestsByBooking method
    const guests = await Guest.getGuestsByBooking(userId, bookingId, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        booking: {
          id: booking._id,
          bookingNumber: booking.bookingNumber || booking._id
        },
        guests,
        count: guests.length
      }
    });
  } catch (error) {
    console.error('Get guests by booking error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching guests by booking'
    });
  }
};

// ==================== GET GUESTS BY ROOM ====================
exports.getGuestsByRoom = async (req, res) => {
  try {
    const { roomId } = req.params;

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Verify room belongs to user using Room model
    const room = isAdmin && req.query.userId
      ? await Room.findById(roomId)
      : await Room.findOne({ _id: roomId, user: userId, isActive: true });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found or access denied'
      });
    }

    // Use model's getGuestsByRoom method
    const guests = await Guest.getGuestsByRoom(userId, roomId, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        room: {
          id: room._id,
          roomNumber: room.roomNumber,
          roomType: room.roomType
        },
        guests,
        count: guests.length
      }
    });
  } catch (error) {
    console.error('Get guests by room error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching guests by room'
    });
  }
};

// ==================== GET GUEST STATISTICS ====================
exports.getGuestStats = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's aggregation methods
    const [guestStats, nationalityStats] = await Promise.all([
      Guest.getGuestStats(userId, isAdmin),
      Guest.getNationalityStats(userId, isAdmin)
    ]);

    // Get additional counts using model methods
    const totalGuests = await Guest.countByUser(userId, {}, isAdmin);
    const currentGuests = await Guest.countByUser(userId, { status: 'checked_in' }, isAdmin);
    const checkedOutGuests = await Guest.countByUser(userId, { status: 'checked_out' }, isAdmin);

    // Format stats
    const formattedStats = {
      summary: {
        totalGuests,
        currentGuests,
        checkedOutGuests,
        noShowGuests: await Guest.countByUser(userId, { status: 'no_show' }, isAdmin),
        cancelledGuests: await Guest.countByUser(userId, { status: 'cancelled' }, isAdmin)
      },
      statusBreakdown: guestStats.reduce((acc, stat) => {
        acc[stat.status] = {
          count: stat.count,
          genderBreakdown: stat.genderBreakdown,
          avgStayDuration: stat.avgStayDuration
        };
        return acc;
      }, {}),
      nationalityBreakdown: nationalityStats.reduce((acc, stat) => {
        acc[stat.nationality] = {
          count: stat.count,
          totalStayDuration: stat.totalStayDuration
        };
        return acc;
      }, {})
    };

    res.status(200).json({
      success: true,
      data: formattedStats
    });
  } catch (error) {
    console.error('Get guest stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching guest statistics'
    });
  }
};

// ==================== SEARCH GUESTS ====================
exports.searchGuests = async (req, res) => {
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

    // Use model's searchGuests method
    const guests = await Guest.searchGuests(userId, query, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        guests,
        count: guests.length
      }
    });
  } catch (error) {
    console.error('Search guests error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while searching guests'
    });
  }
};

// ==================== GET CURRENT GUESTS ====================
exports.getCurrentGuests = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getCurrentGuests method
    const currentGuests = await Guest.getCurrentGuests(userId, isAdmin);

    res.status(200).json({
      success: true,
      data: {
        guests: currentGuests,
        count: currentGuests.length
      }
    });
  } catch (error) {
    console.error('Get current guests error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching current guests'
    });
  }
};

// ==================== GET GUEST DASHBOARD ====================
exports.getGuestDashboard = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getGuestDashboard method
    const dashboardData = await Guest.getGuestDashboard(userId, isAdmin);
    
    if (!dashboardData || dashboardData.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          totalGuests: 0,
          currentGuests: 0,
          statusCounts: {},
          genderCounts: {},
          nationalityCounts: {},
          monthlyStats: []
        }
      });
    }

    const dashboard = dashboardData[0];
    
    const statusCounts = dashboard.statusCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    const genderCounts = dashboard.genderCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    const nationalityCounts = dashboard.nationalityCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    const totalGuests = Object.values(statusCounts).reduce((sum, count) => sum + count, 0);
    const currentGuests = statusCounts.checked_in || 0;

    // Format monthly stats
    const monthlyStats = dashboard.monthlyStats.map(stat => ({
      year: stat._id.year,
      month: stat._id.month,
      count: stat.count,
      avgStayDuration: parseFloat(stat.avgStayDuration.toFixed(2))
    }));

    res.status(200).json({
      success: true,
      data: {
        totalGuests,
        currentGuests,
        statusCounts,
        genderCounts,
        nationalityCounts,
        monthlyStats
      }
    });
  } catch (error) {
    console.error('Get guest dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching guest dashboard'
    });
  }
};

// ==================== BULK DELETE GUESTS ====================
exports.bulkDeleteGuests = async (req, res) => {
  try {
    const { guestIds } = req.body;

    if (!guestIds || !Array.isArray(guestIds) || guestIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Guest IDs array is required'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Remove guests from their bookings first
    const guests = await Guest.findByUser(userId, { _id: { $in: guestIds } }, isAdmin);
    
    const bookingUpdates = guests
      .filter(guest => guest.booking)
      .map(guest => Booking.findByIdAndUpdate(
        guest.booking,
        { $pull: { guests: guest._id } }
      ));

    await Promise.all(bookingUpdates);

    // Soft delete guests using model method
    const result = await Guest.deleteByUser(
      userId,
      { _id: { $in: guestIds } },
      isAdmin
    );

    res.status(200).json({
      success: true,
      message: `Deleted ${result.modifiedCount} guests`,
      data: {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
      }
    });
  } catch (error) {
    console.error('Bulk delete guests error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while bulk deleting guests'
    });
  }
};

// ==================== CHECK-IN GUEST ====================
exports.checkInGuest = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const guest = await Guest.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!guest) {
      return res.status(404).json({
        success: false,
        message: 'Guest not found or access denied'
      });
    }

    // Use safeUpdate to change status
    const updatedGuest = await guest.safeUpdate(userId, { 
      status: 'checked_in',
      checkInDate: new Date()
    });

    res.status(200).json({
      success: true,
      message: 'Guest checked in successfully',
      data: updatedGuest
    });
  } catch (error) {
    console.error('Check-in guest error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while checking in guest'
    });
  }
};

// ==================== CHECK-OUT GUEST ====================
exports.checkOutGuest = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const guest = await Guest.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!guest) {
      return res.status(404).json({
        success: false,
        message: 'Guest not found or access denied'
      });
    }

    // Use safeUpdate to change status
    const updatedGuest = await guest.safeUpdate(userId, { 
      status: 'checked_out',
      checkOutDate: new Date()
    });

    res.status(200).json({
      success: true,
      message: 'Guest checked out successfully',
      data: updatedGuest
    });
  } catch (error) {
    console.error('Check-out guest error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while checking out guest'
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
        checkInDate: new Date(checkInDate),
        checkOutDate: new Date(checkOutDate),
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

    // Populate the response with guest details
    const populatedBooking = await Booking.findById(booking._id)
      .populate('guests')
      .populate('primaryGuest')
      .populate('room', 'roomNumber roomType price amenities');

    res.status(201).json({
      success: true,
      message: `Group booking created successfully with ${guests.length} guests`,
      data: populatedBooking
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