const mongoose = require('mongoose');

const guestSchema = new mongoose.Schema({
  // Guest Personal Information
  firstName: {
    type: String,
    required: [true, 'First name is required'],
    trim: true,
    maxlength: [50, 'First name cannot exceed 50 characters']
  },
  lastName: {
    type: String,
    required: [true, 'Last name is required'],
    trim: true,
    maxlength: [50, 'Last name cannot exceed 50 characters']
  },
  mobileNumber: {
    type: String,
    required: [true, 'Mobile number is required'],
    validate: {
      validator: function(v) {
        return /^[6-9]\d{9}$/.test(v);
      },
      message: 'Please enter a valid 10-digit Indian mobile number'
    }
  },
  
  // ID Proof Information
  idType: {
    type: String,
    required: [true, 'ID type is required'],
    enum: {
      values: ['aadhar', 'passport', 'driving_license', 'voter_id', 'pan_card'],
      message: 'Please select a valid ID type'
    }
  },
  idNumber: {
    type: String,
    required: [true, 'ID number is required'],
    trim: true,
    uppercase: true
  },
  
  // Address Information
  address: {
    street: {
      type: String,
      required: [true, 'Street address is required'],
      trim: true,
      maxlength: [200, 'Street address cannot exceed 200 characters']
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      maxlength: [50, 'City name cannot exceed 50 characters']
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
      maxlength: [50, 'State name cannot exceed 50 characters']
    },
    country: {
      type: String,
      default: 'India',
      trim: true
    },
    pincode: {
      type: String,
      required: [true, 'Pincode is required'],
      validate: {
        validator: function(v) {
          return /^\d{6}$/.test(v);
        },
        message: 'Please enter a valid 6-digit pincode'
      }
    }
  },
  
  // References
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking'
  },
  
  room: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Room'
  },
  
  // Data Isolation - User Reference
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Additional guest information
  email: {
    type: String,
    trim: true,
    lowercase: true,
    match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address']
  },
  
  gender: {
    type: String,
    enum: ['male', 'female', 'other']
  },
  
  dateOfBirth: {
    type: Date
  },
  
  nationality: {
    type: String,
    default: 'Indian'
  },
  
  // Check-in/Check-out dates
  checkInDate: {
    type: Date
  },
  
  checkOutDate: {
    type: Date,
    validate: {
      validator: function(v) {
        // Only validate if both dates exist
        if (v && this.checkInDate) {
          return v > this.checkInDate;
        }
        return true;
      },
      message: 'Check-out date must be after check-in date'
    }
  },
  
  // Guest status
  status: {
    type: String,
    enum: ['checked_in', 'checked_out', 'no_show', 'cancelled'],
    default: 'checked_in'
  },
  
  // Special requests/notes
  specialRequests: {
    type: String,
    maxlength: [500, 'Special requests cannot exceed 500 characters']
  },
  
  // Emergency contact
  emergencyContact: {
    name: String,
    phone: String,
    relationship: String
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

// ==================== INDEXES ====================

// REMOVED unique indexes for mobile number and ID
guestSchema.index({ user: 1, mobileNumber: 1 }); // Not unique
guestSchema.index({ user: 1, booking: 1 });
guestSchema.index({ user: 1, room: 1 });
guestSchema.index({ user: 1, idType: 1, idNumber: 1 }); // Not unique
guestSchema.index({ user: 1, isActive: 1 });
guestSchema.index({ user: 1, status: 1 });
guestSchema.index({ user: 1, 'address.city': 1 });
guestSchema.index({ user: 1, lastName: 1, firstName: 1 });
guestSchema.index({ user: 1, checkInDate: -1 });
guestSchema.index({ user: 1, checkOutDate: 1 });

// ==================== VIRTUAL FIELDS ====================

guestSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`.trim();
});

guestSchema.virtual('fullAddress').get(function() {
  if (!this.address) return '';
  const addr = this.address;
  return `${addr.street}, ${addr.city}, ${addr.state}, ${addr.country} - ${addr.pincode}`.trim();
});

guestSchema.virtual('stayDuration').get(function() {
  if (!this.checkInDate || !this.checkOutDate) return 0;
  const diffTime = Math.abs(this.checkOutDate - this.checkInDate);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

guestSchema.virtual('age').get(function() {
  if (!this.dateOfBirth) return null;
  const today = new Date();
  const birthDate = new Date(this.dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  
  return age;
});

guestSchema.virtual('hasBooking').get(function() {
  return !!this.booking;
});

guestSchema.set('toJSON', { virtuals: true });
guestSchema.set('toObject', { virtuals: true });

// ==================== PRE-SAVE MIDDLEWARE ====================

guestSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  
  // Set checkIn/checkOut dates from booking if not provided
  if (!this.checkInDate && this.booking && this.booking.checkInDate) {
    this.checkInDate = this.booking.checkInDate;
  }
  
  if (!this.checkOutDate && this.booking && this.booking.checkOutDate) {
    this.checkOutDate = this.booking.checkOutDate;
  }
  
  next();
});

// ==================== PRE-VALIDATE MIDDLEWARE ====================

guestSchema.pre('validate', async function(next) {
  // REMOVED uniqueness validation for mobile number and ID
  
  // Validate room and booking ownership if provided
  if (this.room || this.booking) {
    try {
      // Check if user owns the room
      if (this.room) {
        const Room = mongoose.model('Room');
        const room = await Room.findByIdAndUser(this.room, this.user, false);
        if (!room) {
          const error = new Error('Room not found or you do not have access');
          error.name = 'ValidationError';
          return next(error);
        }
      }
      
      // Check if user owns the booking
      if (this.booking) {
        const Booking = mongoose.model('Booking');
        const booking = await Booking.findByIdAndUser(this.booking, this.user, false);
        if (!booking) {
          const error = new Error('Booking not found or you do not have access');
          error.name = 'ValidationError';
          return next(error);
        }
      }
    } catch (error) {
      return next(error);
    }
  }
  
  next();
});

// ==================== INSTANCE METHODS ====================

guestSchema.methods.isOwnedBy = function(userId) {
  return this.user && this.user.toString() === userId.toString();
};

guestSchema.methods.safeUpdate = async function(userId, updateData) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this guest.');
  }
  
  const restrictedFields = ['_id', 'user', 'booking', 'room', 'createdAt'];
  Object.keys(updateData).forEach(key => {
    if (!restrictedFields.includes(key)) {
      this[key] = updateData[key];
    }
  });
  
  return this.save();
};

guestSchema.methods.safeDelete = async function(userId) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this guest.');
  }
  
  // Save the checkInDate and checkOutDate before soft delete
  const checkInDate = this.checkInDate;
  const checkOutDate = this.checkOutDate;
  
  this.isActive = false;
  this.status = 'cancelled';
  
  try {
    const result = await this.save();
    // Restore the dates after successful save
    if (checkInDate) this.checkInDate = checkInDate;
    if (checkOutDate) this.checkOutDate = checkOutDate;
    return result;
  } catch (error) {
    // If save fails, restore the dates
    if (checkInDate) this.checkInDate = checkInDate;
    if (checkOutDate) this.checkOutDate = checkOutDate;
    throw error;
  }
};

guestSchema.methods.checkIn = async function(userId) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this guest.');
  }
  
  if (this.status === 'checked_in') {
    throw new Error('Guest is already checked in');
  }
  
  if (this.status === 'cancelled' || this.status === 'no_show') {
    throw new Error('Cannot check in a cancelled or no-show guest');
  }
  
  this.status = 'checked_in';
  return this.save();
};

guestSchema.methods.checkOut = async function(userId) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this guest.');
  }
  
  if (this.status === 'checked_out') {
    throw new Error('Guest is already checked out');
  }
  
  if (this.status !== 'checked_in') {
    throw new Error('Cannot check out a guest that is not checked in');
  }
  
  this.status = 'checked_out';
  return this.save();
};

guestSchema.methods.isCurrentlyCheckedIn = function() {
  const now = new Date();
  return this.status === 'checked_in' && 
         this.checkInDate && this.checkInDate <= now && 
         this.checkOutDate && this.checkOutDate >= now;
};

// Method to remove from booking without validation errors
guestSchema.methods.removeFromBooking = async function(userId) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this guest.');
  }
  
  // Temporarily disable validation for checkInDate and checkOutDate
  this.$ignore('checkInDate');
  this.$ignore('checkOutDate');
  
  // Clear booking reference
  this.booking = undefined;
  
  try {
    const result = await this.save({ validateBeforeSave: false });
    return result;
  } catch (error) {
    throw error;
  }
};

// ==================== STATIC METHODS ====================

guestSchema.statics.forUser = function(userId, isAdmin = false) {
  const query = this.find();
  
  if (!isAdmin) {
    query.where('user').equals(userId);
  }
  
  query.where('isActive').equals(true);
  return query;
};

guestSchema.statics.findByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  filter.isActive = true;
  return this.find(filter).sort({ checkInDate: -1, lastName: 1, firstName: 1 });
};

guestSchema.statics.findByIdAndUser = function(guestId, userId, isAdmin = false) {
  const filter = { _id: guestId, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.findOne(filter);
};

// Find existing guest by mobile number or ID (for repeat guest detection)
guestSchema.statics.findExistingGuest = function(userId, mobileNumber, idType, idNumber) {
  return this.findOne({
    user: userId,
    isActive: true,
    $or: [
      { mobileNumber: mobileNumber },
      { idType: idType, idNumber: idNumber }
    ]
  });
};

// Get all guests by mobile number (to see guest history)
guestSchema.statics.getGuestHistory = function(userId, mobileNumber) {
  return this.find({
    user: userId,
    mobileNumber: mobileNumber,
    isActive: true
  }).sort({ checkInDate: -1 });
};

guestSchema.statics.getGuestsByStatus = function(userId, status, isAdmin = false) {
  const filter = { status: status, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkInDate: -1 });
};

guestSchema.statics.getGuestsByRoom = function(userId, roomId, isAdmin = false) {
  const filter = { room: roomId, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkInDate: -1 });
};

guestSchema.statics.getGuestsByBooking = function(userId, bookingId, isAdmin = false) {
  const filter = { booking: bookingId, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ lastName: 1, firstName: 1 });
};

guestSchema.statics.getCurrentGuests = function(userId, filters = {}, isAdmin = false) {
  const now = new Date();
  const filter = { 
    status: 'checked_in',
    checkInDate: { $lte: now },
    checkOutDate: { $gte: now },
    isActive: true,
    ...filters
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkOutDate: 1, lastName: 1, firstName: 1 });
};

guestSchema.statics.getUpcomingCheckIns = function(userId, filters = {}, isAdmin = false) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const filter = { 
    status: { $in: ['checked_in'] },
    checkInDate: { $gte: today },
    isActive: true,
    ...filters
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkInDate: 1, lastName: 1, firstName: 1 });
};

guestSchema.statics.getUpcomingCheckOuts = function(userId, filters = {}, isAdmin = false) {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  const filter = { 
    status: 'checked_in',
    checkOutDate: { $gte: today, $lte: tomorrow },
    isActive: true,
    ...filters
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkOutDate: 1, lastName: 1, firstName: 1 });
};

guestSchema.statics.countByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.countDocuments(filter);
};

guestSchema.statics.updateByUser = function(userId, conditions, updateData, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.updateMany(filter, { ...updateData, updatedAt: Date.now() });
};

guestSchema.statics.deleteByUser = function(userId, conditions, isAdmin = false) {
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

// Special method to delete guest without validation issues
guestSchema.statics.safeDeleteById = async function(guestId, userId, isAdmin = false) {
  const filter = { _id: guestId, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.findOneAndUpdate(
    filter,
    { 
      isActive: false,
      status: 'cancelled',
      updatedAt: Date.now()
    },
    { new: true, runValidators: false }
  );
};

// ==================== AGGREGATION METHODS ====================

guestSchema.statics.getGuestStats = function(userId, isAdmin = false) {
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
        maleCount: {
          $sum: { $cond: [{ $eq: ['$gender', 'male'] }, 1, 0] }
        },
        femaleCount: {
          $sum: { $cond: [{ $eq: ['$gender', 'female'] }, 1, 0] }
        },
        otherCount: {
          $sum: { $cond: [{ $eq: ['$gender', 'other'] }, 1, 0] }
        },
        totalStayDays: {
          $sum: {
            $cond: [
              { $and: ['$checkInDate', '$checkOutDate'] },
              {
                $divide: [
                  { $subtract: ['$checkOutDate', '$checkInDate'] },
                  1000 * 60 * 60 * 24
                ]
              },
              0
            ]
          }
        }
      }
    },
    {
      $project: {
        status: '$_id',
        count: 1,
        maleCount: 1,
        femaleCount: 1,
        otherCount: 1,
        totalStayDays: { $round: ['$totalStayDays', 2] },
        avgStayDays: {
          $cond: [
            { $eq: ['$count', 0] },
            0,
            { $divide: ['$totalStayDays', '$count'] }
          ]
        },
        _id: 0
      }
    },
    { $sort: { status: 1 } }
  ]);
};

guestSchema.statics.getNationalityStats = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
  if (!isAdmin) {
    matchStage.$match.user = mongoose.Types.ObjectId.createFromHexString(userId);
  }
  
  return this.aggregate([
    matchStage,
    {
      $group: {
        _id: '$nationality',
        count: { $sum: 1 },
        totalStayDuration: {
          $sum: {
            $cond: [
              { $and: ['$checkInDate', '$checkOutDate'] },
              {
                $divide: [
                  { $subtract: ['$checkOutDate', '$checkInDate'] },
                  1000 * 60 * 60 * 24
                ]
              },
              0
            ]
          }
        },
        avgStayDuration: {
          $avg: {
            $cond: [
              { $and: ['$checkInDate', '$checkOutDate'] },
              {
                $divide: [
                  { $subtract: ['$checkOutDate', '$checkInDate'] },
                  1000 * 60 * 60 * 24
                ]
              },
              0
            ]
          }
        }
      }
    },
    {
      $project: {
        nationality: '$_id',
        count: 1,
        totalStayDuration: { $round: ['$totalStayDuration', 2] },
        avgStayDuration: { $round: ['$avgStayDuration', 2] },
        _id: 0
      }
    },
    { $sort: { count: -1 } }
  ]);
};

guestSchema.statics.getGuestDashboard = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
  if (!isAdmin) {
    matchStage.$match.user = mongoose.Types.ObjectId.createFromHexString(userId);
  }
  
  const today = new Date();
  const thirtyDaysAgo = new Date(today.getTime() - (30 * 24 * 60 * 60 * 1000));
  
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
        genderStats: [
          {
            $group: {
              _id: '$gender',
              count: { $sum: 1 }
            }
          }
        ],
        nationalityStats: [
          {
            $group: {
              _id: '$nationality',
              count: { $sum: 1 }
            }
          },
          { $sort: { count: -1 } },
          { $limit: 10 }
        ],
        monthlyArrivals: [
          {
            $match: {
              checkInDate: { $gte: thirtyDaysAgo }
            }
          },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$checkInDate' } },
              count: { $sum: 1 }
            }
          },
          { $sort: { '_id': -1 } },
          { $limit: 30 }
        ],
        cityStats: [
          {
            $group: {
              _id: '$address.city',
              count: { $sum: 1 }
            }
          },
          { $sort: { count: -1 } },
          { $limit: 10 }
        ],
        idTypeStats: [
          {
            $group: {
              _id: '$idType',
              count: { $sum: 1 }
            }
          },
          { $sort: { count: -1 } }
        ]
      }
    }
  ]);
};

guestSchema.statics.searchGuests = function(userId, searchTerm, isAdmin = false) {
  const filter = {
    isActive: true,
    $or: [
      { firstName: { $regex: searchTerm, $options: 'i' } },
      { lastName: { $regex: searchTerm, $options: 'i' } },
      { mobileNumber: { $regex: searchTerm, $options: 'i' } },
      { idNumber: { $regex: searchTerm, $options: 'i' } },
      { email: { $regex: searchTerm, $options: 'i' } },
      { 'address.city': { $regex: searchTerm, $options: 'i' } },
      { 'address.street': { $regex: searchTerm, $options: 'i' } }
    ]
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ checkInDate: -1, lastName: 1, firstName: 1 });
};

// ==================== PRE-FIND MIDDLEWARE ====================

guestSchema.pre(/^find/, function(next) {
  if (this.getFilter().isActive === undefined) {
    this.where('isActive').equals(true);
  }
  next();
});

guestSchema.pre(/^find/, function(next) {
  if (this._mongooseOptions.populate === false) {
    return next();
  }
  
  if (this._mongooseOptions.populate && this._mongooseOptions.populate.length > 0) {
    return next();
  }
  
  this.populate({
    path: 'room',
    select: 'roomNumber roomType price status'
  }).populate({
    path: 'booking',
    select: 'bookingReference checkInDate checkOutDate totalAmount status'
  });
  
  next();
});

module.exports = mongoose.model('Guest', guestSchema);