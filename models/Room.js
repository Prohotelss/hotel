

const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema({
  roomNumber: {
    type: String,
    required: [true, 'Room number is required'],
    trim: true,
    uppercase: true
  },
  roomType: {
    type: String,
    // required: [true, 'Room type is required'],
    enum: ['Standard', 'Deluxe', 'Suite', 'Executive', 'Presidential'],
    default: 'Standard'
  },
  price: {
    type: Number,
    required: [true, 'Room price is required'],
    min: [0, 'Price cannot be negative']
  },
  maxAdults: {
    type: Number,
    required: [true, 'Maximum adults capacity is required'],
    min: [1, 'At least 1 adult capacity required'],
    max: [10, 'Maximum 10 adults allowed']
  },
  maxChildren: {
    type: Number,
    default: 0,
    min: [0, 'Children capacity cannot be negative'],
    max: [10, 'Maximum 10 children allowed']
  },
  amenities: [{
    type: String,
    trim: true
  }],
  status: {
    type: String,
    enum: ['available', 'occupied', 'maintenance', 'cleaning', 'reserved'],
    default: 'available'
  },
  description: {
    type: String,
    maxlength: [500, 'Description cannot exceed 500 characters'],
    trim: true
  },
  images: [{
    url: String,
    caption: String
  }],
  // User reference for data isolation
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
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

// Update the updatedAt field before saving
roomSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Index for better query performance
roomSchema.index({ user: 1, roomNumber: 1 }, { unique: true });
roomSchema.index({ user: 1, status: 1 });
roomSchema.index({ user: 1, roomType: 1 });
roomSchema.index({ user: 1, isActive: 1 });

// Virtual for total capacity
roomSchema.virtual('totalCapacity').get(function() {
  return this.maxAdults + this.maxChildren;
});

// ==================== INSTANCE METHODS ====================

// Method to check if room is available for booking
roomSchema.methods.isAvailableForBooking = function() {
  return this.status === 'available' && this.isActive;
};

// Method to check if user owns this room
roomSchema.methods.isOwnedBy = function(userId) {
  return this.user.toString() === userId.toString();
};

// Method to safely update room (checks ownership)
roomSchema.methods.safeUpdate = async function(userId, updateData) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this room.');
  }
  
  Object.keys(updateData).forEach(key => {
    if (key !== 'user' && key !== '_id') {
      this[key] = updateData[key];
    }
  });
  
  return this.save();
};

// Method to soft delete room (checks ownership)
roomSchema.methods.safeDelete = async function(userId) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this room.');
  }
  
  this.isActive = false;
  return this.save();
};

// ==================== STATIC METHODS ====================

// Base query builder for user-specific queries
roomSchema.statics.forUser = function(userId, isAdmin = false) {
  const query = this.find();
  
  if (!isAdmin) {
    query.where('user').equals(userId);
  }
  
  query.where('isActive').equals(true);
  return query;
};

// Get rooms by user (with optional admin override)
roomSchema.statics.findByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  filter.isActive = true;
  return this.find(filter);
};

// Get single room by ID and user (with optional admin override)
roomSchema.statics.findByIdAndUser = function(roomId, userId, isAdmin = false) {
  const filter = { _id: roomId, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.findOne(filter);
};

// Get rooms by status for a user (with optional admin override)
roomSchema.statics.getRoomsByStatus = function(userId, status, isAdmin = false) {
  const filter = { status: status, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter);
};

// Get available rooms for booking (with optional admin override)
roomSchema.statics.getAvailableRooms = function(userId, filters = {}, isAdmin = false) {
  const filter = { 
    status: 'available',
    isActive: true,
    ...filters 
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ price: 1, roomNumber: 1 });
};

// Count rooms for user (with optional admin override)
roomSchema.statics.countByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.countDocuments(filter);
};

// Update multiple rooms with ownership check (with optional admin override)
roomSchema.statics.updateByUser = function(userId, conditions, updateData, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.updateMany(filter, updateData);
};

// Soft delete rooms with ownership check (with optional admin override)
roomSchema.statics.deleteByUser = function(userId, conditions, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.updateMany(filter, { isActive: false });
};

// ==================== AGGREGATION METHODS ====================

// Get room statistics for a user (with optional admin override)
roomSchema.statics.getRoomStats = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
  if (!isAdmin) {
    matchStage.$match.user = mongoose.Types.ObjectId(userId);
  }
  
  return this.aggregate([
    matchStage,
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalRevenue: { $sum: '$price' },
        avgPrice: { $avg: '$price' },
        minPrice: { $min: '$price' },
        maxPrice: { $max: '$price' }
      }
    },
    {
      $project: {
        status: '$_id',
        count: 1,
        totalRevenue: 1,
        avgPrice: { $round: ['$avgPrice', 2] },
        minPrice: 1,
        maxPrice: 1,
        _id: 0
      }
    },
    { $sort: { status: 1 } }
  ]);
};

// Get room type statistics for a user (with optional admin override)
roomSchema.statics.getRoomTypeStats = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
  if (!isAdmin) {
    matchStage.$match.user = mongoose.Types.ObjectId(userId);
  }
  
  return this.aggregate([
    matchStage,
    {
      $group: {
        _id: '$roomType',
        count: { $sum: 1 },
        totalRevenue: { $sum: '$price' },
        avgPrice: { $avg: '$price' }
      }
    },
    {
      $project: {
        roomType: '$_id',
        count: 1,
        totalRevenue: 1,
        avgPrice: { $round: ['$avgPrice', 2] },
        _id: 0
      }
    },
    { $sort: { roomType: 1 } }
  ]);
};

// Get room dashboard data for a user (with optional admin override)
roomSchema.statics.getRoomDashboard = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
  if (!isAdmin) {
    matchStage.$match.user = mongoose.Types.ObjectId(userId);
  }
  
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
        typeCounts: [
          {
            $group: {
              _id: '$roomType',
              count: { $sum: 1 }
            }
          }
        ],
        revenueStats: [
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$price' },
              avgPrice: { $avg: '$price' },
              maxPrice: { $max: '$price' },
              minPrice: { $min: '$price' },
              roomCount: { $sum: 1 }
            }
          }
        ]
      }
    }
  ]);
};

// Search rooms for a user (with optional admin override)
roomSchema.statics.searchRooms = function(userId, searchTerm, isAdmin = false) {
  const filter = {
    isActive: true,
    $or: [
      { roomNumber: { $regex: searchTerm, $options: 'i' } },
      { description: { $regex: searchTerm, $options: 'i' } }
    ]
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ roomNumber: 1 });
};

// ==================== PRE-SAVE VALIDATIONS ====================

// Validate room number uniqueness per user before save
roomSchema.pre('save', async function(next) {
  if (this.isModified('roomNumber')) {
    const existingRoom = await this.constructor.findOne({
      user: this.user,
      roomNumber: this.roomNumber,
      _id: { $ne: this._id },
      isActive: true
    });
    
    if (existingRoom) {
      const error = new Error('Room number already exists for this user');
      error.name = 'ValidationError';
      next(error);
      return;
    }
  }
  next();
});

// ==================== QUERY MIDDLEWARE ====================

// Automatically filter by isActive: true for all queries (except explicit overrides)
roomSchema.pre(/^find/, function(next) {
  // Only add isActive filter if it's not explicitly set
  if (this.getFilter().isActive === undefined) {
    this.where('isActive').equals(true);
  }
  next();
});

// In your Room model, update these aggregation methods:

// Get room statistics for a user (with optional admin override)
roomSchema.statics.getRoomStats = function(userId, isAdmin = false) {
  // Build match stage
  const matchStage = { 
    $match: { 
      isActive: true 
    } 
  };
  
  // Add user filter for non-admin
  if (!isAdmin) {
    const userObjectId = mongoose.Types.ObjectId.isValid(userId) 
      ? new mongoose.Types.ObjectId(userId)
      : new mongoose.Types.ObjectId(userId);
    
    matchStage.$match.user = userObjectId;
  }
  
  return this.aggregate([
    matchStage,
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalRevenue: { $sum: '$price' },
        avgPrice: { $avg: '$price' },
        minPrice: { $min: '$price' },
        maxPrice: { $max: '$price' }
      }
    },
    {
      $project: {
        status: '$_id',
        count: 1,
        totalRevenue: 1,
        avgPrice: { $round: ['$avgPrice', 2] },
        minPrice: 1,
        maxPrice: 1,
        _id: 0
      }
    },
    { $sort: { status: 1 } }
  ]);
};

// Get room type statistics for a user (with optional admin override)
roomSchema.statics.getRoomTypeStats = function(userId, isAdmin = false) {
  // Build match stage
  const matchStage = { 
    $match: { 
      isActive: true 
    } 
  };
  
  // Add user filter for non-admin
  if (!isAdmin) {
    const userObjectId = mongoose.Types.ObjectId.isValid(userId) 
      ? new mongoose.Types.ObjectId(userId)
      : new mongoose.Types.ObjectId(userId);
    
    matchStage.$match.user = userObjectId;
  }
  
  return this.aggregate([
    matchStage,
    {
      $group: {
        _id: '$roomType',
        count: { $sum: 1 },
        totalRevenue: { $sum: '$price' },
        avgPrice: { $avg: '$price' }
      }
    },
    {
      $project: {
        roomType: '$_id',
        count: 1,
        totalRevenue: 1,
        avgPrice: { $round: ['$avgPrice', 2] },
        _id: 0
      }
    },
    { $sort: { roomType: 1 } }
  ]);
};

// Get room dashboard data for a user (with optional admin override)
roomSchema.statics.getRoomDashboard = function(userId, isAdmin = false) {
  // Build match stage
  const matchStage = { 
    $match: { 
      isActive: true 
    } 
  };
  
  // Add user filter for non-admin
  if (!isAdmin) {
    const userObjectId = mongoose.Types.ObjectId.isValid(userId) 
      ? new mongoose.Types.ObjectId(userId)
      : new mongoose.Types.ObjectId(userId);
    
    matchStage.$match.user = userObjectId;
  }
  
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
        typeCounts: [
          {
            $group: {
              _id: '$roomType',
              count: { $sum: 1 }
            }
          }
        ],
        revenueStats: [
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$price' },
              avgPrice: { $avg: '$price' },
              maxPrice: { $max: '$price' },
              minPrice: { $min: '$price' },
              roomCount: { $sum: 1 }
            }
          }
        ]
      }
    }
  ]);
};

// Automatically populate user info (optional)
roomSchema.pre(/^find/, function(next) {
  // You can add .populate('user', 'name email') here if needed
  next();
});

module.exports = mongoose.model('Room', roomSchema);