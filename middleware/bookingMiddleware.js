




const Booking = require('../models/Booking');
const Room = require('../models/Room');

// ==================== DEPRECATED - DO NOT USE ====================
// Middleware to automatically filter bookings by user
// exports.autoFilterUserBookings = (req, res, next) => {
//   // THIS MIDDLEWARE CAUSES DATA LEAKS AND RACE CONDITIONS
//   // REMOVE IT FROM YOUR ROUTES COMPLETELY
// };

// ==================== SIMPLIFIED OWNERSHIP MIDDLEWARE ====================
exports.ensureBookingOwnership = async (req, res, next) => {
  try {
    const bookingId = req.params.id;
    
    if (!bookingId) {
      return next();
    }

    // Use the model's findByIdAndUser method for proper data isolation
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or access denied'
      });
    }

    req.booking = booking;
    next();
  } catch (error) {
    console.error('Booking ownership check error:', error);
    res.status(500).json({
      success: false,
      message: 'Error checking booking ownership'
    });
  }
};

// ==================== SET USER FOR NEW BOOKINGS ====================
exports.setUserForBooking = (req, res, next) => {
  // Only set user for non-admin users creating new bookings
  if (req.user.role !== 'admin' && req.method === 'POST') {
    req.body.user = req.user.id;
  }
  next();
};

// ==================== VALIDATE ROOM OWNERSHIP FOR BOOKINGS ====================
exports.validateRoomOwnershipForBooking = async (req, res, next) => {
  try {
    const { room } = req.body;
    
    if (!room) {
      return next();
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's findByIdAndUser method to check room ownership
    const roomExists = await Room.findByIdAndUser(room, userId, isAdmin);
    
    if (!roomExists) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only book your own rooms.'
      });
    }
    
    next();
  } catch (error) {
    console.error('Room ownership validation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error validating room ownership'
    });
  }
};

// ==================== VALIDATE BOOKING DATES ====================
exports.validateBookingDates = (req, res, next) => {
  const { checkInDate, checkOutDate } = req.body;
  
  if (req.method === 'POST' || req.method === 'PUT') {
    // Validate check-in date is not in the past for new bookings
    if (checkInDate) {
      const checkIn = new Date(checkInDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      if (checkIn < today && req.method === 'POST') {
        return res.status(400).json({
          success: false,
          message: 'Check-in date cannot be in the past'
        });
      }
    }
    
    // Validate check-out date is after check-in date
    if (checkInDate && checkOutDate) {
      const checkIn = new Date(checkInDate);
      const checkOut = new Date(checkOutDate);
      
      if (checkOut <= checkIn) {
        return res.status(400).json({
          success: false,
          message: 'Check-out date must be after check-in date'
        });
      }
    }
  }
  
  next();
};

// ==================== CHECK ROOM AVAILABILITY ====================
exports.checkRoomAvailability = async (req, res, next) => {
  try {
    const { room, checkInDate, checkOutDate } = req.body;
    const bookingId = req.params.id; // For updates
    
    if (!room || !checkInDate || !checkOutDate) {
      return next();
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's checkRoomAvailability method
    const isAvailable = await Booking.checkRoomAvailability(
      userId,
      room,
      checkInDate,
      checkOutDate,
      bookingId,
      isAdmin
    );

    if (!isAvailable) {
      return res.status(409).json({
        success: false,
        message: 'Room is not available for the selected dates'
      });
    }
    
    next();
  } catch (error) {
    console.error('Room availability check error:', error);
    res.status(500).json({
      success: false,
      message: 'Error checking room availability'
    });
  }
};

// ==================== VALIDATE GUEST CAPACITY ====================
exports.validateGuestCapacity = async (req, res, next) => {
  try {
    const { room, numberOfAdults = 0, numberOfChildren = 0 } = req.body;
    
    if (!room) {
      return next();
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Get room details
    const roomDetails = await Room.findByIdAndUser(room, userId, isAdmin);
    
    if (!roomDetails) {
      return res.status(404).json({
        success: false,
        message: 'Room not found or access denied'
      });
    }

    // Check capacity
    const totalGuests = parseInt(numberOfAdults) + parseInt(numberOfChildren);
    if (totalGuests > roomDetails.totalCapacity) {
      return res.status(400).json({
        success: false,
        message: `Room capacity exceeded. Max capacity: ${roomDetails.totalCapacity}`
      });
    }

    // Check individual capacities
    if (parseInt(numberOfAdults) > roomDetails.maxAdults) {
      return res.status(400).json({
        success: false,
        message: `Room can accommodate maximum ${roomDetails.maxAdults} adults`
      });
    }

    if (parseInt(numberOfChildren) > roomDetails.maxChildren) {
      return res.status(400).json({
        success: false,
        message: `Room can accommodate maximum ${roomDetails.maxChildren} children`
      });
    }
    
    next();
  } catch (error) {
    console.error('Guest capacity validation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error validating guest capacity'
    });
  }
};

// ==================== VALIDATE PAYMENT AMOUNTS ====================
exports.validatePaymentAmounts = (req, res, next) => {
  const { totalAmount, advancePaid } = req.body;
  
  if (totalAmount !== undefined && advancePaid !== undefined) {
    // Validate amounts are positive
    if (totalAmount < 0) {
      return res.status(400).json({
        success: false,
        message: 'Total amount cannot be negative'
      });
    }
    
    if (advancePaid < 0) {
      return res.status(400).json({
        success: false,
        message: 'Advance amount cannot be negative'
      });
    }
    
    // Validate advance doesn't exceed total
    if (advancePaid > totalAmount) {
      return res.status(400).json({
        success: false,
        message: 'Advance amount cannot exceed total amount'
      });
    }
  }
  
  next();
};

// ==================== REQUEST-SCOPED BOOKING HELPER ====================
exports.bookingHelper = (req, res, next) => {
  // Attach helper methods to request
  req.bookingHelper = {
    // Get bookings for current user (with admin support)
    getBookings: async (conditions = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.findByUser(userId, conditions, isAdmin);
    },
    
    // Get single booking with ownership check
    getBooking: async (bookingId) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.findByIdAndUser(bookingId, userId, isAdmin);
    },
    
    // Get booking by reference with ownership check
    getBookingByReference: async (reference) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.findByReferenceAndUser(reference, userId, isAdmin);
    },
    
    // Count bookings for current user
    countBookings: async (conditions = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.countByUser(userId, conditions, isAdmin);
    },
    
    // Check room availability
    checkAvailability: async (roomId, checkInDate, checkOutDate, excludeBookingId = null) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.checkRoomAvailability(
        userId, 
        roomId, 
        checkInDate, 
        checkOutDate, 
        excludeBookingId, 
        isAdmin
      );
    },
    
    // Get upcoming bookings
    getUpcomingBookings: async (filters = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.getUpcomingBookings(userId, filters, isAdmin);
    },
    
    // Get current bookings
    getCurrentBookings: async (filters = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.getCurrentBookings(userId, filters, isAdmin);
    },
    
    // Get bookings by status
    getBookingsByStatus: async (status, filters = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.getBookingsByStatus(userId, status, isAdmin);
    },
    
    // Get bookings for a specific room
    getRoomBookings: async (roomId, filters = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.getRoomBookings(userId, roomId, filters, isAdmin);
    },
    
    // Search bookings
    searchBookings: async (searchTerm) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Booking.searchBookings(userId, searchTerm, isAdmin);
    },
    
    // Check if user can access booking
    canAccessBooking: async (bookingId) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      
      const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
      return { canAccess: !!booking, booking };
    }
  };
  
  next();
};

// ==================== GROUP BOOKING VALIDATION ====================
exports.validateGroupBooking = async (req, res, next) => {
  try {
    const { guests, bookingType = 'single' } = req.body;
    
    if (bookingType === 'group') {
      // Validate guests array
      if (!guests || !Array.isArray(guests) || guests.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'At least one guest is required for group booking'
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

      // Validate each guest has required fields
      for (let i = 0; i < guests.length; i++) {
        const guest = guests[i];
        if (!guest.firstName || !guest.mobileNumber) {
          return res.status(400).json({
            success: false,
            message: `Guest ${i + 1} is missing required fields (firstName and mobileNumber are required)`
          });
        }
      }
    }
    
    next();
  } catch (error) {
    console.error('Group booking validation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error validating group booking'
    });
  }
};

// ==================== CHECK-IN/CHECK-OUT VALIDATION ====================
exports.validateCheckInOut = async (req, res, next) => {
  try {
    const bookingId = req.params.id;
    const action = req.body.action || req.path.split('/').pop(); // Get action from URL or body
    
    if (!bookingId || (!action || (action !== 'checkin' && action !== 'checkout'))) {
      return next();
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or access denied'
      });
    }

    // Store booking in request for controller to use
    req.booking = booking;
    
    next();
  } catch (error) {
    console.error('Check-in/out validation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error validating check-in/out'
    });
  }
};







// const Booking = require('../models/Booking');
// const Room = require('../models/Room');
// const Payment = require('../models/Payment'); // Add Payment import

// // ==================== DEPRECATED - DO NOT USE ====================
// // Middleware to automatically filter bookings by user
// // exports.autoFilterUserBookings = (req, res, next) => {
// //   // THIS MIDDLEWARE CAUSES DATA LEAKS AND RACE CONDITIONS
// //   // REMOVE IT FROM YOUR ROUTES COMPLETELY
// // };

// // ==================== SIMPLIFIED OWNERSHIP MIDDLEWARE ====================
// exports.ensureBookingOwnership = async (req, res, next) => {
//   try {
//     const bookingId = req.params.id;
    
//     if (!bookingId) {
//       return next();
//     }

//     // Use the model's findByIdAndUser method for proper data isolation
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     req.booking = booking;
//     next();
//   } catch (error) {
//     console.error('Booking ownership check error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error checking booking ownership'
//     });
//   }
// };

// // ==================== PAYMENT OWNERSHIP MIDDLEWARE ====================
// exports.ensurePaymentOwnership = async (req, res, next) => {
//   try {
//     const paymentId = req.params.paymentId || req.params.id;
    
//     if (!paymentId) {
//       return next();
//     }

//     // Use Payment model's findByIdAndUser method
//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const payment = await Payment.findByIdAndUser(paymentId, userId, isAdmin);
    
//     if (!payment) {
//       return res.status(404).json({
//         success: false,
//         message: 'Payment not found or access denied'
//       });
//     }

//     req.payment = payment;
//     next();
//   } catch (error) {
//     console.error('Payment ownership check error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error checking payment ownership'
//     });
//   }
// };

// // ==================== SET USER FOR NEW BOOKINGS ====================
// exports.setUserForBooking = (req, res, next) => {
//   // Only set user for non-admin users creating new bookings
//   if (req.user.role !== 'admin' && req.method === 'POST') {
//     req.body.user = req.user.id;
//   }
//   next();
// };

// // ==================== VALIDATE ROOM OWNERSHIP FOR BOOKINGS ====================
// exports.validateRoomOwnershipForBooking = async (req, res, next) => {
//   try {
//     const { room } = req.body;
    
//     if (!room) {
//       return next();
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Use model's findByIdAndUser method to check room ownership
//     const roomExists = await Room.findByIdAndUser(room, userId, isAdmin);
    
//     if (!roomExists) {
//       return res.status(403).json({
//         success: false,
//         message: 'Access denied. You can only book your own rooms.'
//       });
//     }
    
//     next();
//   } catch (error) {
//     console.error('Room ownership validation error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error validating room ownership'
//     });
//   }
// };

// // ==================== VALIDATE BOOKING DATES ====================
// exports.validateBookingDates = (req, res, next) => {
//   const { checkInDate, checkOutDate } = req.body;
  
//   if (req.method === 'POST' || req.method === 'PUT') {
//     // Validate check-in date is not in the past for new bookings
//     if (checkInDate) {
//       const checkIn = new Date(checkInDate);
//       const today = new Date();
//       today.setHours(0, 0, 0, 0);
      
//       if (checkIn < today && req.method === 'POST') {
//         return res.status(400).json({
//           success: false,
//           message: 'Check-in date cannot be in the past'
//         });
//       }
//     }
    
//     // Validate check-out date is after check-in date
//     if (checkInDate && checkOutDate) {
//       const checkIn = new Date(checkInDate);
//       const checkOut = new Date(checkOutDate);
      
//       if (checkOut <= checkIn) {
//         return res.status(400).json({
//           success: false,
//           message: 'Check-out date must be after check-in date'
//         });
//       }
//     }
//   }
  
//   next();
// };

// // ==================== CHECK ROOM AVAILABILITY ====================
// exports.checkRoomAvailability = async (req, res, next) => {
//   try {
//     const { room, checkInDate, checkOutDate } = req.body;
//     const bookingId = req.params.id; // For updates
    
//     if (!room || !checkInDate || !checkOutDate) {
//       return next();
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Use model's checkRoomAvailability method
//     const isAvailable = await Booking.checkRoomAvailability(
//       userId,
//       room,
//       checkInDate,
//       checkOutDate,
//       bookingId,
//       isAdmin
//     );

//     if (!isAvailable) {
//       return res.status(409).json({
//         success: false,
//         message: 'Room is not available for the selected dates'
//       });
//     }
    
//     next();
//   } catch (error) {
//     console.error('Room availability check error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error checking room availability'
//     });
//   }
// };

// // ==================== VALIDATE GUEST CAPACITY ====================
// exports.validateGuestCapacity = async (req, res, next) => {
//   try {
//     const { room, numberOfAdults = 0, numberOfChildren = 0 } = req.body;
    
//     if (!room) {
//       return next();
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     // Get room details
//     const roomDetails = await Room.findByIdAndUser(room, userId, isAdmin);
    
//     if (!roomDetails) {
//       return res.status(404).json({
//         success: false,
//         message: 'Room not found or access denied'
//       });
//     }

//     // Check capacity
//     const totalGuests = parseInt(numberOfAdults) + parseInt(numberOfChildren);
//     if (totalGuests > roomDetails.totalCapacity) {
//       return res.status(400).json({
//         success: false,
//         message: `Room capacity exceeded. Max capacity: ${roomDetails.totalCapacity}`
//       });
//     }

//     // Check individual capacities
//     if (parseInt(numberOfAdults) > roomDetails.maxAdults) {
//       return res.status(400).json({
//         success: false,
//         message: `Room can accommodate maximum ${roomDetails.maxAdults} adults`
//       });
//     }

//     if (parseInt(numberOfChildren) > roomDetails.maxChildren) {
//       return res.status(400).json({
//         success: false,
//         message: `Room can accommodate maximum ${roomDetails.maxChildren} children`
//       });
//     }
    
//     next();
//   } catch (error) {
//     console.error('Guest capacity validation error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error validating guest capacity'
//     });
//   }
// };

// // ==================== VALIDATE TOTAL AMOUNT (UPDATED FOR SEPARATE PAYMENTS) ====================
// exports.validateTotalAmount = (req, res, next) => {
//   const { totalAmount } = req.body;
  
//   if (totalAmount !== undefined) {
//     // Validate amount is positive
//     if (totalAmount <= 0) {
//       return res.status(400).json({
//         success: false,
//         message: 'Total amount must be greater than 0'
//       });
//     }
//   }
  
//   next();
// };

// // ==================== VALIDATE PAYMENT AMOUNT (NEW) ====================
// exports.validatePaymentAmount = async (req, res, next) => {
//   try {
//     const { amount } = req.body;
//     const bookingId = req.params.id;
    
//     if (!amount || amount <= 0) {
//       return res.status(400).json({
//         success: false,
//         message: 'Payment amount must be greater than 0'
//       });
//     }

//     // If there's a booking ID, check if payment exceeds remaining balance
//     if (bookingId) {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      
//       const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
//       if (booking) {
//         const paymentSummary = await booking.getPaymentSummary(userId);
//         const netPaid = paymentSummary.totalPaid - paymentSummary.totalRefunded;
//         const remainingAmount = booking.totalAmount - netPaid;
        
//         if (amount > remainingAmount) {
//           return res.status(400).json({
//             success: false,
//             message: `Payment amount exceeds remaining balance. Max payment: ${remainingAmount}`
//           });
//         }
//       }
//     }
    
//     next();
//   } catch (error) {
//     console.error('Payment amount validation error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error validating payment amount'
//     });
//   }
// };

// // ==================== VALIDATE REFUND AMOUNT (NEW) ====================
// exports.validateRefundAmount = async (req, res, next) => {
//   try {
//     const { amount } = req.body;
//     const paymentId = req.params.paymentId || req.params.id;
    
//     if (!paymentId) {
//       return next();
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     // Get the payment
//     const payment = await Payment.findByIdAndUser(paymentId, userId, isAdmin);
//     if (!payment) {
//       return res.status(404).json({
//         success: false,
//         message: 'Payment not found or access denied'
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

//     // Store payment for controller use
//     req.payment = payment;
    
//     next();
//   } catch (error) {
//     console.error('Refund amount validation error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error validating refund amount'
//     });
//   }
// };

// // ==================== REQUEST-SCOPED BOOKING HELPER (UPDATED) ====================
// exports.bookingHelper = (req, res, next) => {
//   // Attach helper methods to request
//   req.bookingHelper = {
//     // Get bookings for current user (with admin support)
//     getBookings: async (conditions = {}) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.findByUser(userId, conditions, isAdmin);
//     },
    
//     // Get single booking with ownership check
//     getBooking: async (bookingId) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.findByIdAndUser(bookingId, userId, isAdmin);
//     },
    
//     // Get booking by reference with ownership check
//     getBookingByReference: async (reference) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.findByReferenceAndUser(reference, userId, isAdmin);
//     },
    
//     // Count bookings for current user
//     countBookings: async (conditions = {}) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.countByUser(userId, conditions, isAdmin);
//     },
    
//     // Check room availability
//     checkAvailability: async (roomId, checkInDate, checkOutDate, excludeBookingId = null) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.checkRoomAvailability(
//         userId, 
//         roomId, 
//         checkInDate, 
//         checkOutDate, 
//         excludeBookingId, 
//         isAdmin
//       );
//     },
    
//     // Get upcoming bookings
//     getUpcomingBookings: async (filters = {}) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.getUpcomingBookings(userId, filters, isAdmin);
//     },
    
//     // Get current bookings
//     getCurrentBookings: async (filters = {}) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.getCurrentBookings(userId, filters, isAdmin);
//     },
    
//     // Get bookings by status
//     getBookingsByStatus: async (status, filters = {}) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.getBookingsByStatus(userId, status, isAdmin);
//     },
    
//     // Get bookings for a specific room
//     getRoomBookings: async (roomId, filters = {}) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.getRoomBookings(userId, roomId, filters, isAdmin);
//     },
    
//     // Search bookings
//     searchBookings: async (searchTerm) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Booking.searchBookings(userId, searchTerm, isAdmin);
//     },
    
//     // Check if user can access booking
//     canAccessBooking: async (bookingId) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      
//       const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
//       return { canAccess: !!booking, booking };
//     },
    
//     // Get payments for booking
//     getBookingPayments: async (bookingId) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Payment.findByBooking(bookingId, userId, isAdmin);
//     },
    
//     // Get payment summary
//     getPaymentSummary: async (bookingId) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      
//       const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
//       if (!booking) return null;
      
//       return booking.getPaymentSummary(userId);
//     },
    
//     // Get payment by ID
//     getPayment: async (paymentId) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
//       return Payment.findByIdAndUser(paymentId, userId, isAdmin);
//     },
    
//     // Make a payment for booking
//     makePayment: async (bookingId, paymentData) => {
//       const isAdmin = req.user.role === 'admin';
//       const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      
//       const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
//       if (!booking) throw new Error('Booking not found or access denied');
      
//       return booking.makePayment(userId, paymentData);
//     }
//   };
  
//   next();
// };

// // ==================== GROUP BOOKING VALIDATION ====================
// exports.validateGroupBooking = async (req, res, next) => {
//   try {
//     const { guests, bookingType = 'single' } = req.body;
    
//     if (bookingType === 'group') {
//       // Validate guests array
//       if (!guests || !Array.isArray(guests) || guests.length === 0) {
//         return res.status(400).json({
//           success: false,
//           message: 'At least one guest is required for group booking'
//         });
//       }

//       // Check for duplicate mobile numbers
//       const mobileNumbers = guests.map(guest => guest.mobileNumber);
//       const uniqueMobileNumbers = [...new Set(mobileNumbers)];
//       if (uniqueMobileNumbers.length !== guests.length) {
//         return res.status(400).json({
//           success: false,
//           message: 'Duplicate mobile numbers found in guest list'
//         });
//       }

//       // Validate each guest has required fields
//       for (let i = 0; i < guests.length; i++) {
//         const guest = guests[i];
//         if (!guest.firstName || !guest.mobileNumber) {
//           return res.status(400).json({
//             success: false,
//             message: `Guest ${i + 1} is missing required fields (firstName and mobileNumber are required)`
//           });
//         }
//       }
//     }
    
//     next();
//   } catch (error) {
//     console.error('Group booking validation error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error validating group booking'
//     });
//   }
// };

// // ==================== CHECK-IN/CHECK-OUT VALIDATION ====================
// exports.validateCheckInOut = async (req, res, next) => {
//   try {
//     const bookingId = req.params.id;
//     const action = req.body.action || req.path.split('/').pop(); // Get action from URL or body
    
//     if (!bookingId || (!action || (action !== 'checkin' && action !== 'checkout'))) {
//       return next();
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

//     const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
    
//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: 'Booking not found or access denied'
//       });
//     }

//     // Store booking in request for controller to use
//     req.booking = booking;
    
//     next();
//   } catch (error) {
//     console.error('Check-in/out validation error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error validating check-in/out'
//     });
//   }
// };

// // ==================== VALIDATE UPDATE TOTAL AMOUNT (NEW) ====================
// exports.validateUpdateTotalAmount = async (req, res, next) => {
//   try {
//     const { totalAmount } = req.body;
//     const bookingId = req.params.id;
    
//     if (totalAmount === undefined || !bookingId) {
//       return next();
//     }

//     // Validate total amount is positive
//     if (totalAmount <= 0) {
//       return res.status(400).json({
//         success: false,
//         message: 'Total amount must be greater than 0'
//       });
//     }

//     const isAdmin = req.user.role === 'admin';
//     const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
//     const booking = await Booking.findByIdAndUser(bookingId, userId, isAdmin);
//     if (booking) {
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
    
//     next();
//   } catch (error) {
//     console.error('Update total amount validation error:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error validating total amount update'
//     });
//   }
// };