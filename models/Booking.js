const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  // Booking Information
  bookingReference: {
    type: String,
    unique: true
  },
  checkInDate: {
    type: Date,
    required: [true, 'Check-in date is required'],
    validate: {
      validator: function(v) {
        // Convert to date without time for comparison
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const checkIn = new Date(v);
        checkIn.setHours(0, 0, 0, 0);
        
        // Only validate future date for new bookings, not updates
        if (this.isNew) {
          return checkIn >= today;
        }
        return true;
      },
      message: 'Check-in date cannot be in the past for new bookings'
    }
  },
  checkOutDate: {
    type: Date,
    required: [true, 'Check-out date is required'],
    validate: {
      validator: function(v) {
        const checkOut = new Date(v);
        const checkIn = new Date(this.checkInDate);
        // Must be at least one day after check-in
        return checkOut > checkIn;
      },
      message: 'Check-out date must be after check-in date'
    }
  },
  
  // Group Information
  bookingType: {
    type: String,
    enum: ['single', 'group'],
    default: 'single'
  },
  groupName: {
    type: String,
    trim: true,
    maxlength: [100, 'Group name cannot exceed 100 characters']
  },
  
  // Guest Information
  numberOfAdults: {
    type: Number,
    required: [true, 'Number of adults is required'],
    min: [1, 'At least 1 adult is required'],
    max: [10, 'Maximum 10 adults allowed']
  },
  numberOfChildren: {
    type: Number,
    default: 0,
    min: [0, 'Number of children cannot be negative'],
    max: [10, 'Maximum 10 children allowed']
  },
  
  // Payment Information
  totalAmount: {
    type: Number,
    required: [true, 'Total amount is required'],
    min: [0, 'Total amount cannot be negative']
  },
  advancePaid: {
    type: Number,
    required: [true, 'Advance amount is required'],
    min: [0, 'Advance amount cannot be negative'],
    validate: {
      validator: function(v) {
        return v <= this.totalAmount;
      },
      message: 'Advance amount cannot exceed total amount'
    }
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'partially_paid', 'fully_paid', 'refunded'],
    default: 'pending'
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'card', 'upi', 'bank_transfer', 'cheque'],
    default: 'cash'
  },
  
  // Status & Additional Info
  status: {
    type: String,
    enum: ['confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'],
    default: 'confirmed'
  },
  
  specialRequests: {
    type: String,
    maxlength: [500, 'Special requests cannot exceed 500 characters'],
    trim: true
  },
  
  // References
  room: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Room',
    required: [true, 'Room assignment is required']
  },
  
  // Array of guests for group bookings
  guests: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Guest'
  }],
  
  // Primary guest (main contact person)
  primaryGuest: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Guest'
  },
  
  // Data Isolation - User Reference
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // System Fields
  isActive: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// ==================== VIRTUAL FIELDS ====================

bookingSchema.virtual('remainingAmount').get(function() {
  return Math.max(0, this.totalAmount - this.advancePaid);
});

bookingSchema.virtual('stayDuration').get(function() {
  if (!this.checkInDate || !this.checkOutDate) return 0;
  const diffTime = Math.abs(this.checkOutDate - this.checkInDate);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

bookingSchema.virtual('totalGuests').get(function() {
  return (this.numberOfAdults || 0) + (this.numberOfChildren || 0);
});

bookingSchema.virtual('checkedGuestsCount').get(function() {
  return this.guests ? this.guests.length : 0;
});

// Renamed to avoid conflict with isActive field
bookingSchema.virtual('isBookingActive').get(function() {
  const today = new Date();
  return this.status === 'confirmed' || 
         this.status === 'checked_in' ||
         (this.status === 'checked_out' && this.checkOutDate >= today);
});

bookingSchema.set('toJSON', { virtuals: true });
bookingSchema.set('toObject', { virtuals: true });

// ==================== INDEXES ====================

bookingSchema.index({ user: 1, bookingReference: 1 }, { unique: true });
bookingSchema.index({ user: 1, status: 1 });
bookingSchema.index({ user: 1, checkInDate: 1 });
bookingSchema.index({ user: 1, checkOutDate: 1 });
bookingSchema.index({ user: 1, paymentStatus: 1 });
bookingSchema.index({ user: 1, room: 1 });
bookingSchema.index({ user: 1, isActive: 1 });
bookingSchema.index({ user: 1, bookingType: 1 });
bookingSchema.index({ user: 1, createdAt: -1 });
// Compound index for date range queries
bookingSchema.index({ user: 1, checkInDate: 1, checkOutDate: 1 });

// ==================== PRE-SAVE MIDDLEWARE ====================

bookingSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  
  // Auto-generate booking reference if not provided
  if (!this.bookingReference) {
    const timestamp = Date.now().toString().slice(-8);
    const random = Math.random().toString(36).substr(2, 4).toUpperCase();
    this.bookingReference = `BK${timestamp}${random}`;
  }
  
  // Auto-update payment status based on advance paid
  if (this.advancePaid >= this.totalAmount) {
    this.paymentStatus = 'fully_paid';
  } else if (this.advancePaid > 0) {
    this.paymentStatus = 'partially_paid';
  } else {
    this.paymentStatus = 'pending';
  }
  
  // Set booking type based on number of guests
  if (this.guests && this.guests.length > 1) {
    this.bookingType = 'group';
  }
  
  next();
});

// ==================== POST-SAVE MIDDLEWARE ====================

bookingSchema.post('save', async function() {
  try {
    // Import Room model here to avoid circular dependency
    const Room = mongoose.model('Room');
    
    // Update room status based on booking status
    let roomStatus = 'available';
    if (this.status === 'confirmed' || this.status === 'checked_in') {
      roomStatus = 'occupied';
    }
    
    await Room.findByIdAndUpdate(
      this.room,
      { status: roomStatus },
      { runValidators: false }
    );
    
  } catch (error) {
    console.error('Error updating room status after booking save:', error);
  }
});

// ==================== INSTANCE METHODS ====================

bookingSchema.methods.isOwnedBy = function(userId) {
  return this.user && this.user.toString() === userId.toString();
};

bookingSchema.methods.safeUpdate = async function(userId, updateData) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this booking.');
  }
  
  // Prevent updating critical fields
  const restrictedFields = ['_id', 'user', 'bookingReference', 'createdAt'];
  Object.keys(updateData).forEach(key => {
    if (!restrictedFields.includes(key)) {
      this[key] = updateData[key];
    }
  });
  
  return this.save();
};

bookingSchema.methods.safeDelete = async function(userId) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this booking.');
  }
  
  this.isActive = false;
  this.status = 'cancelled';
  
  // Update room status back to available
  const Room = mongoose.model('Room');
  await Room.findByIdAndUpdate(
    this.room,
    { status: 'available' },
    { runValidators: false }
  );
  
  return this.save();
};

bookingSchema.methods.checkIn = async function(userId) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this booking.');
  }
  
  if (this.status === 'checked_in') {
    throw new Error('Booking is already checked in');
  }
  
  if (this.status === 'cancelled' || this.status === 'no_show') {
    throw new Error('Cannot check in a cancelled or no-show booking');
  }
  
  this.status = 'checked_in';
  
  // Update room status
  const Room = mongoose.model('Room');
  await Room.findByIdAndUpdate(
    this.room,
    { status: 'occupied' },
    { runValidators: false }
  );
  
  return this.save();
};

bookingSchema.methods.checkOut = async function(userId) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this booking.');
  }
  
  if (this.status === 'checked_out') {
    throw new Error('Booking is already checked out');
  }
  
  if (this.status !== 'checked_in') {
    throw new Error('Cannot check out a booking that is not checked in');
  }
  
  this.status = 'checked_out';
  
  // Update room status back to available
  const Room = mongoose.model('Room');
  await Room.findByIdAndUpdate(
    this.room,
    { status: 'available' },
    { runValidators: false }
  );
  
  return this.save();
};

// ==================== STATIC METHODS (Matching Room Model Pattern) ====================

bookingSchema.statics.forUser = function(userId, isAdmin = false) {
  const query = this.find();
  
  if (!isAdmin) {
    query.where('user').equals(userId);
  }
  
  query.where('isActive').equals(true);
  return query;
};

bookingSchema.statics.findByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  filter.isActive = true;
  return this.find(filter).sort({ checkInDate: -1 });
};

bookingSchema.statics.findByIdAndUser = function(bookingId, userId, isAdmin = false) {
  const filter = { _id: bookingId, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.findOne(filter);
};

bookingSchema.statics.findByReferenceAndUser = function(reference, userId, isAdmin = false) {
  const filter = { bookingReference: reference, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.findOne(filter);
};

bookingSchema.statics.getBookingsByStatus = function(userId, status, isAdmin = false) {
  const filter = { status: status, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkInDate: 1 });
};

bookingSchema.statics.getUpcomingBookings = function(userId, filters = {}, isAdmin = false) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const filter = { 
    status: { $in: ['confirmed'] },
    checkInDate: { $gte: today },
    isActive: true,
    ...filters 
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkInDate: 1 });
};

bookingSchema.statics.getCurrentBookings = function(userId, filters = {}, isAdmin = false) {
  const today = new Date();
  
  const filter = { 
    status: { $in: ['checked_in', 'confirmed'] },
    checkInDate: { $lte: today },
    checkOutDate: { $gte: today },
    isActive: true,
    ...filters 
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkOutDate: 1 });
};

bookingSchema.statics.getRoomBookings = function(userId, roomId, filters = {}, isAdmin = false) {
  const filter = { 
    room: roomId,
    isActive: true,
    ...filters 
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkInDate: -1 });
};

bookingSchema.statics.checkRoomAvailability = async function(userId, roomId, checkInDate, checkOutDate, excludeBookingId = null, isAdmin = false) {
  // Convert to Date objects
  const checkIn = new Date(checkInDate);
  const checkOut = new Date(checkOutDate);
  
  const filter = {
    room: roomId,
    isActive: true,
    status: { $nin: ['cancelled', 'no_show'] },
    $or: [
      // Booking overlaps with requested dates
      {
        checkInDate: { $lt: checkOut },
        checkOutDate: { $gt: checkIn }
      }
    ]
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  if (excludeBookingId) {
    filter._id = { $ne: excludeBookingId };
  }
  
  const conflictingBookings = await this.countDocuments(filter);
  return conflictingBookings === 0;
};

bookingSchema.statics.countByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.countDocuments(filter);
};

bookingSchema.statics.updateByUser = function(userId, conditions, updateData, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.updateMany(filter, { ...updateData, updatedAt: Date.now() });
};

bookingSchema.statics.deleteByUser = function(userId, conditions, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.updateMany(filter, { 
    isActive: false,
    status: 'cancelled',
    updatedAt: Date.now()
  });
};

// ==================== AGGREGATION METHODS ====================

bookingSchema.statics.getBookingStats = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
  if (!isAdmin) {
    matchStage.$match.user = mongoose.Types.ObjectId.createFromHexString(userId);
  }
  
  return this.aggregate([
    matchStage,
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalRevenue: { $sum: '$totalAmount' },
        totalAdvance: { $sum: '$advancePaid' },
        avgAmount: { $avg: '$totalAmount' }
      }
    },
    {
      $project: {
        status: '$_id',
        count: 1,
        totalRevenue: 1,
        totalAdvance: 1,
        remainingAmount: { $subtract: ['$totalRevenue', '$totalAdvance'] },
        avgAmount: { $round: ['$avgAmount', 2] },
        _id: 0
      }
    },
    { $sort: { status: 1 } }
  ]);
};

bookingSchema.statics.getBookingDashboard = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
  if (!isAdmin) {
    matchStage.$match.user = mongoose.Types.ObjectId.createFromHexString(userId);
  }
  
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  
  return this.aggregate([
    matchStage,
    {
      $facet: {
        statusCounts: [
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 }
            }
          }
        ],
        paymentStatusCounts: [
          {
            $group: {
              _id: '$paymentStatus',
              count: { $sum: 1 }
            }
          }
        ],
        revenueStats: [
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$totalAmount' },
              totalAdvance: { $sum: '$advancePaid' },
              avgBookingValue: { $avg: '$totalAmount' },
              bookingCount: { $sum: 1 }
            }
          }
        ],
        recentBookings: [
          {
            $match: {
              createdAt: { $gte: thirtyDaysAgo }
            }
          },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
              count: { $sum: 1 },
              dailyRevenue: { $sum: '$totalAmount' }
            }
          },
          { $sort: { '_id': -1 } },
          { $limit: 30 }
        ]
      }
    }
  ]);
};

bookingSchema.statics.searchBookings = function(userId, searchTerm, isAdmin = false) {
  const filter = {
    isActive: true,
    $or: [
      { bookingReference: { $regex: searchTerm, $options: 'i' } },
      { groupName: { $regex: searchTerm, $options: 'i' } },
      { specialRequests: { $regex: searchTerm, $options: 'i' } }
    ]
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkInDate: -1 });
};

// ==================== PRE-FIND MIDDLEWARE ====================

bookingSchema.pre(/^find/, function(next) {
  // Only add isActive filter if it's not explicitly set
  if (this.getFilter().isActive === undefined) {
    this.where('isActive').equals(true);
  }
  next();
});

bookingSchema.pre(/^find/, function(next) {
  // Don't populate if explicitly disabled
  if (this._mongooseOptions.populate === false) {
    return next();
  }
  
  // Check if populate has already been called
  if (this._mongooseOptions.populate && this._mongooseOptions.populate.length > 0) {
    return next();
  }
  
  // Populate with minimal fields for efficiency
  this.populate({
    path: 'room',
    select: 'roomNumber roomType price maxAdults maxChildren status'
  });
  
  next();
});

// ==================== PRE-VALIDATE MIDDLEWARE ====================
bookingSchema.pre('validate', async function(next) {
  // Only validate for new bookings or when dates/room changes
  if (this.isNew || this.isModified('checkInDate') || this.isModified('checkOutDate') || this.isModified('room')) {
    
    try {
      const Room = mongoose.model('Room');
      
      // Check if room exists and user owns it
      const room = await Room.findByIdAndUser(this.room, this.user, false);
      
      if (!room) {
        const error = new Error('Room not found or you do not have access');
        error.name = 'ValidationError';
        return next(error);
      }
      
      // Check room capacity
      const totalGuests = this.totalGuests;
      if (totalGuests > room.totalCapacity) {
        const error = new Error(`Room capacity exceeded. Max capacity: ${room.totalCapacity}`);
        error.name = 'ValidationError';
        return next(error);
      }
      
      // Check room availability
      if (!room.isAvailableForBooking() && this.isNew) {
        const error = new Error('Room is not available for booking');
        error.name = 'ValidationError';
        return next(error);
      }
      
      // Check date availability
      const isAvailable = await this.constructor.checkRoomAvailability(
        this.user, 
        this.room, 
        this.checkInDate, 
        this.checkOutDate, 
        this._id
      );
      
      if (!isAvailable) {
        const error = new Error('Room is not available for the selected dates');
        error.name = 'ValidationError';
        return next(error);
      }
      
    } catch (error) {
      next(error);
    }
  }
  
  next();
});


module.exports = mongoose.model('Booking', bookingSchema);



















// const mongoose = require('mongoose');

// const bookingSchema = new mongoose.Schema({
//   // Booking Information
//   bookingReference: {
//     type: String,
//     unique: true
//   },
//   checkInDate: {
//     type: Date,
//     required: [true, 'Check-in date is required'],
//     validate: {
//       validator: function(v) {
//         // Convert to date without time for comparison
//         const today = new Date();
//         today.setHours(0, 0, 0, 0);
//         const checkIn = new Date(v);
//         checkIn.setHours(0, 0, 0, 0);
        
//         // Only validate future date for new bookings, not updates
//         if (this.isNew) {
//           return checkIn >= today;
//         }
//         return true;
//       },
//       message: 'Check-in date cannot be in the past for new bookings'
//     }
//   },
//   checkOutDate: {
//     type: Date,
//     required: [true, 'Check-out date is required'],
//     validate: {
//       validator: function(v) {
//         const checkOut = new Date(v);
//         const checkIn = new Date(this.checkInDate);
//         // Must be at least one day after check-in
//         return checkOut > checkIn;
//       },
//       message: 'Check-out date must be after check-in date'
//     }
//   },
  
//   // Group Information
//   bookingType: {
//     type: String,
//     enum: ['single', 'group'],
//     default: 'single'
//   },
//   groupName: {
//     type: String,
//     trim: true,
//     maxlength: [100, 'Group name cannot exceed 100 characters']
//   },
  
//   // Guest Information
//   numberOfAdults: {
//     type: Number,
//     required: [true, 'Number of adults is required'],
//     min: [1, 'At least 1 adult is required'],
//     max: [10, 'Maximum 10 adults allowed']
//   },
//   numberOfChildren: {
//     type: Number,
//     default: 0,
//     min: [0, 'Number of children cannot be negative'],
//     max: [10, 'Maximum 10 children allowed']
//   },
  
//   // Payment Information (now simplified - just totals)
//   totalAmount: {
//     type: Number,
//     required: [true, 'Total amount is required'],
//     min: [0, 'Total amount cannot be negative']
//   },
  
//   // Status & Additional Info
//   status: {
//     type: String,
//     enum: ['confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'],
//     default: 'confirmed'
//   },
  
//   specialRequests: {
//     type: String,
//     maxlength: [500, 'Special requests cannot exceed 500 characters'],
//     trim: true
//   },
  
//   // References
//   room: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: 'Room',
//     required: [true, 'Room assignment is required']
//   },
  
//   // Array of guests for group bookings
//   guests: [{
//     type: mongoose.Schema.Types.ObjectId,
//     ref: 'Guest'
//   }],
  
//   // Primary guest (main contact person)
//   primaryGuest: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: 'Guest'
//   },
  
//   // Data Isolation - User Reference
//   user: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: 'User',
//     required: true
//   },
  
//   // System Fields
//   isActive: {
//     type: Boolean,
//     default: true
//   },
//   createdAt: {
//     type: Date,
//     default: Date.now
//   },
//   updatedAt: {
//     type: Date,
//     default: Date.now
//   }
// });

// // ==================== VIRTUAL FIELDS ====================

// bookingSchema.virtual('stayDuration').get(function() {
//   if (!this.checkInDate || !this.checkOutDate) return 0;
//   const diffTime = Math.abs(this.checkOutDate - this.checkInDate);
//   return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
// });

// bookingSchema.virtual('totalGuests').get(function() {
//   return (this.numberOfAdults || 0) + (this.numberOfChildren || 0);
// });

// bookingSchema.virtual('checkedGuestsCount').get(function() {
//   return this.guests ? this.guests.length : 0;
// });

// // Virtual for payments (will be populated when needed)
// bookingSchema.virtual('payments', {
//   ref: 'Payment',
//   localField: '_id',
//   foreignField: 'booking',
//   justOne: false
// });

// // Renamed to avoid conflict with isActive field
// bookingSchema.virtual('isBookingActive').get(function() {
//   const today = new Date();
//   return this.status === 'confirmed' || 
//          this.status === 'checked_in' ||
//          (this.status === 'checked_out' && this.checkOutDate >= today);
// });

// bookingSchema.set('toJSON', { virtuals: true });
// bookingSchema.set('toObject', { virtuals: true });

// // ==================== INDEXES ====================

// bookingSchema.index({ user: 1, bookingReference: 1 }, { unique: true });
// bookingSchema.index({ user: 1, status: 1 });
// bookingSchema.index({ user: 1, checkInDate: 1 });
// bookingSchema.index({ user: 1, checkOutDate: 1 });
// bookingSchema.index({ user: 1, room: 1 });
// bookingSchema.index({ user: 1, isActive: 1 });
// bookingSchema.index({ user: 1, bookingType: 1 });
// bookingSchema.index({ user: 1, createdAt: -1 });
// // Compound index for date range queries
// bookingSchema.index({ user: 1, checkInDate: 1, checkOutDate: 1 });

// // ==================== PRE-SAVE MIDDLEWARE ====================

// bookingSchema.pre('save', async function(next) {
//   this.updatedAt = Date.now();
  
//   // Auto-generate booking reference if not provided
//   if (!this.bookingReference) {
//     const timestamp = Date.now().toString().slice(-8);
//     const random = Math.random().toString(36).substr(2, 4).toUpperCase();
//     this.bookingReference = `BK${timestamp}${random}`;
//   }
  
//   // Set booking type based on number of guests
//   if (this.guests && this.guests.length > 1) {
//     this.bookingType = 'group';
//   }
  
//   next();
// });

// // ==================== POST-SAVE MIDDLEWARE ====================

// bookingSchema.post('save', async function() {
//   try {
//     // Import Room model here to avoid circular dependency
//     const Room = mongoose.model('Room');
    
//     // Update room status based on booking status
//     let roomStatus = 'available';
//     if (this.status === 'confirmed' || this.status === 'checked_in') {
//       roomStatus = 'occupied';
//     }
    
//     await Room.findByIdAndUpdate(
//       this.room,
//       { status: roomStatus },
//       { runValidators: false }
//     );
    
//   } catch (error) {
//     console.error('Error updating room status after booking save:', error);
//   }
// });

// // ==================== INSTANCE METHODS ====================

// bookingSchema.methods.isOwnedBy = function(userId) {
//   return this.user && this.user.toString() === userId.toString();
// };

// bookingSchema.methods.getPaymentSummary = async function(userId) {
//   if (!this.isOwnedBy(userId)) {
//     throw new Error('Access denied. You do not own this booking.');
//   }
  
//   const Payment = mongoose.model('Payment');
//   return Payment.getPaymentSummary(this._id, userId);
// };

// bookingSchema.methods.calculatePaymentStatus = async function(userId) {
//   if (!this.isOwnedBy(userId)) {
//     throw new Error('Access denied. You do not own this booking.');
//   }
  
//   const Payment = mongoose.model('Payment');
//   const summary = await Payment.getPaymentSummary(this._id, userId);
  
//   const totalPaidAfterRefund = summary.totalPaid - summary.totalRefunded;
  
//   if (totalPaidAfterRefund >= this.totalAmount) {
//     return 'fully_paid';
//   } else if (totalPaidAfterRefund > 0) {
//     return 'partially_paid';
//   } else {
//     return 'pending';
//   }
// };

// bookingSchema.methods.makePayment = async function(userId, paymentData) {
//   if (!this.isOwnedBy(userId)) {
//     throw new Error('Access denied. You do not own this booking.');
//   }
  
//   const Payment = mongoose.model('Payment');
  
//   const payment = new Payment({
//     booking: this._id,
//     user: this.user,
//     amount: paymentData.amount,
//     paymentType: paymentData.paymentType || 'advance',
//     paymentMethod: paymentData.paymentMethod || 'cash',
//     transactionId: paymentData.transactionId,
//     notes: paymentData.notes
//   });
  
//   return payment.save();
// };

// bookingSchema.methods.safeUpdate = async function(userId, updateData) {
//   if (!this.isOwnedBy(userId)) {
//     throw new Error('Access denied. You do not own this booking.');
//   }
  
//   // Prevent updating critical fields
//   const restrictedFields = ['_id', 'user', 'bookingReference', 'createdAt'];
//   Object.keys(updateData).forEach(key => {
//     if (!restrictedFields.includes(key)) {
//       this[key] = updateData[key];
//     }
//   });
  
//   return this.save();
// };

// bookingSchema.methods.safeDelete = async function(userId) {
//   if (!this.isOwnedBy(userId)) {
//     throw new Error('Access denied. You do not own this booking.');
//   }
  
//   this.isActive = false;
//   this.status = 'cancelled';
  
//   // Also deactivate all associated payments
//   const Payment = mongoose.model('Payment');
//   await Payment.updateMany(
//     { booking: this._id, user: userId },
//     { isActive: false }
//   );
  
//   // Update room status back to available
//   const Room = mongoose.model('Room');
//   await Room.findByIdAndUpdate(
//     this.room,
//     { status: 'available' },
//     { runValidators: false }
//   );
  
//   return this.save();
// };

// bookingSchema.methods.checkIn = async function(userId) {
//   if (!this.isOwnedBy(userId)) {
//     throw new Error('Access denied. You do not own this booking.');
//   }
  
//   if (this.status === 'checked_in') {
//     throw new Error('Booking is already checked in');
//   }
  
//   if (this.status === 'cancelled' || this.status === 'no_show') {
//     throw new Error('Cannot check in a cancelled or no-show booking');
//   }
  
//   this.status = 'checked_in';
  
//   // Update room status
//   const Room = mongoose.model('Room');
//   await Room.findByIdAndUpdate(
//     this.room,
//     { status: 'occupied' },
//     { runValidators: false }
//   );
  
//   return this.save();
// };

// bookingSchema.methods.checkOut = async function(userId) {
//   if (!this.isOwnedBy(userId)) {
//     throw new Error('Access denied. You do not own this booking.');
//   }
  
//   if (this.status === 'checked_out') {
//     throw new Error('Booking is already checked out');
//   }
  
//   if (this.status !== 'checked_in') {
//     throw new Error('Cannot check out a booking that is not checked in');
//   }
  
//   this.status = 'checked_out';
  
//   // Update room status back to available
//   const Room = mongoose.model('Room');
//   await Room.findByIdAndUpdate(
//     this.room,
//     { status: 'available' },
//     { runValidators: false }
//   );
  
//   return this.save();
// };

// // ==================== STATIC METHODS (Matching Room Model Pattern) ====================

// // ... (Keep all existing static methods from your original code, but remove payment-related ones)
// // Only need to update methods that had payment references

// bookingSchema.statics.getBookingStats = function(userId, isAdmin = false) {
//   const matchStage = { $match: { isActive: true } };
  
//   if (!isAdmin) {
//     matchStage.$match.user = mongoose.Types.ObjectId.createFromHexString(userId);
//   }
  
//   return this.aggregate([
//     matchStage,
//     {
//       $lookup: {
//         from: 'payments',
//         let: { bookingId: '$_id' },
//         pipeline: [
//           {
//             $match: {
//               $expr: {
//                 $and: [
//                   { $eq: ['$booking', '$$bookingId'] },
//                   { $eq: ['$isActive', true] },
//                   { $eq: ['$status', 'completed'] }
//                 ]
//               }
//             }
//           },
//           {
//             $group: {
//               _id: '$booking',
//               totalPaid: { $sum: '$amount' },
//               refunds: {
//                 $sum: {
//                   $cond: [{ $eq: ['$paymentType', 'refund'] }, '$amount', 0]
//                 }
//               }
//             }
//           }
//         ],
//         as: 'paymentInfo'
//       }
//     },
//     {
//       $addFields: {
//         netPaid: {
//           $cond: {
//             if: { $gt: [{ $size: '$paymentInfo' }, 0] },
//             then: {
//               $subtract: [
//                 { $arrayElemAt: ['$paymentInfo.totalPaid', 0] },
//                 { $arrayElemAt: ['$paymentInfo.refunds', 0] }
//               ]
//             },
//             else: 0
//           }
//         }
//       }
//     },
//     {
//       $group: {
//         _id: '$status',
//         count: { $sum: 1 },
//         totalRevenue: { $sum: '$totalAmount' },
//         totalPaid: { $sum: '$netPaid' },
//         avgAmount: { $avg: '$totalAmount' }
//       }
//     },
//     {
//       $project: {
//         status: '$_id',
//         count: 1,
//         totalRevenue: 1,
//         totalPaid: 1,
//         remainingAmount: { $subtract: ['$totalRevenue', '$totalPaid'] },
//         avgAmount: { $round: ['$avgAmount', 2] },
//         _id: 0
//       }
//     },
//     { $sort: { status: 1 } }
//   ]);
// };

// // ... (Keep other static methods, update only those that reference payment fields)

// // ==================== PRE-FIND MIDDLEWARE ====================

// bookingSchema.pre(/^find/, function(next) {
//   // Only add isActive filter if it's not explicitly set
//   if (this.getFilter().isActive === undefined) {
//     this.where('isActive').equals(true);
//   }
//   next();
// });

// bookingSchema.pre(/^find/, function(next) {
//   // Don't populate if explicitly disabled
//   if (this._mongooseOptions.populate === false) {
//     return next();
//   }
  
//   // Check if populate has already been called
//   if (this._mongooseOptions.populate && this._mongooseOptions.populate.length > 0) {
//     return next();
//   }
  
//   // Populate with minimal fields for efficiency
//   this.populate({
//     path: 'room',
//     select: 'roomNumber roomType price maxAdults maxChildren status'
//   });
  
//   next();
// });

// // ==================== PRE-VALIDATE MIDDLEWARE ====================

// //.(Keep the existing pre-validate middleware)


// bookingSchema.pre('validate', async function(next) {
//   // Only validate for new bookings or when dates/room changes
//   if (this.isNew || this.isModified('checkInDate') || this.isModified('checkOutDate') || this.isModified('room')) {
    
//     try {
//       const Room = mongoose.model('Room');
      
//       // Check if room exists and user owns it
//       const room = await Room.findByIdAndUser(this.room, this.user, false);
      
//       if (!room) {
//         const error = new Error('Room not found or you do not have access');
//         error.name = 'ValidationError';
//         return next(error);
//       }
      
//       // Check room capacity
//       const totalGuests = this.totalGuests;
//       if (totalGuests > room.totalCapacity) {
//         const error = new Error(`Room capacity exceeded. Max capacity: ${room.totalCapacity}`);
//         error.name = 'ValidationError';
//         return next(error);
//       }
      
//       // Check room availability
//       if (!room.isAvailableForBooking() && this.isNew) {
//         const error = new Error('Room is not available for booking');
//         error.name = 'ValidationError';
//         return next(error);
//       }
      
//       // Check date availability
//       const isAvailable = await this.constructor.checkRoomAvailability(
//         this.user, 
//         this.room, 
//         this.checkInDate, 
//         this.checkOutDate, 
//         this._id
//       );
      
//       if (!isAvailable) {
//         const error = new Error('Room is not available for the selected dates');
//         error.name = 'ValidationError';
//         return next(error);
//       }
      
//     } catch (error) {
//       next(error);
//     }
//   }
  
//   next();
// });


// module.exports = mongoose.model('Booking', bookingSchema);