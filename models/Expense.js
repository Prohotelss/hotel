const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  // Basic Expense Information
  title: {
    type: String,
    required: [true, 'Expense title is required'],
    trim: true,
    maxlength: [100, 'Expense title cannot exceed 100 characters']
  },
  amount: {
    type: Number,
    required: [true, 'Expense amount is required'],
    min: [1, 'Expense amount must be at least ₹1']
  },
  category: {
    type: String,
    required: [true, 'Expense category is required'],
    enum: [
      'staff_salary',
      'electricity',
      'water',
      'internet',
      'maintenance',
      'food_supplies',
      'rent',
      'transport',
      'miscellaneous',
      ''
    ]
  },
  paymentMethod: {
    type: String,
    required: [true, 'Payment method is required'],
    enum: ['cash', 'bank_transfer', 'upi', 'card','check'],
    default: 'cash'
  },
  expenseDate: {
    type: Date,
    required: [true, 'Expense date is required'],
    default: Date.now
  },
  
  // Additional Details
  description: {
    type: String,
    trim: true,
    maxlength: [200, 'Description cannot exceed 200 characters']
  },
  vendorName: {
    type: String,
    trim: true,
    maxlength: [100, 'Vendor name cannot exceed 100 characters']
  },
  
  // Status
  status: {
    type: String,
    enum: ['pending', 'paid'],
    default: 'paid'
  },
  
  // Recurring Expense Feature (optional)
  isRecurring: {
    type: Boolean,
    default: false
  },
  recurringInterval: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', 'yearly', null],
    default: null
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

// Update the updatedAt field before saving
expenseSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Index for better query performance and data isolation
expenseSchema.index({ user: 1, expenseDate: 1 });
expenseSchema.index({ user: 1, category: 1 });
expenseSchema.index({ user: 1, status: 1 });
expenseSchema.index({ user: 1, isActive: 1 });
expenseSchema.index({ user: 1, paymentMethod: 1 });

// Virtual for formatted amount
expenseSchema.virtual('formattedAmount').get(function() {
  return `₹${this.amount.toLocaleString('en-IN')}`;
});

// Virtual for formatted date
expenseSchema.virtual('formattedDate').get(function() {
  return this.expenseDate.toLocaleDateString('en-IN');
});

// Virtual for human-readable category
expenseSchema.virtual('categoryLabel').get(function() {
  const categoryLabels = {
    'staff_salary': 'Staff Salary',
    'electricity': 'Electricity',
    'water': 'Water',
    'internet': 'Internet',
    'maintenance': 'Maintenance',
    'food_supplies': 'Food Supplies',
    'rent': 'Rent',
    'transport': 'Transport',
    'miscellaneous': 'Miscellaneous'
  };
  return categoryLabels[this.category] || this.category;
});

// Virtual for human-readable payment method
expenseSchema.virtual('paymentMethodLabel').get(function() {
  const paymentLabels = {
    'cash': 'Cash',
    'bank_transfer': 'Bank Transfer',
    'upi': 'UPI',
    'card': 'Card'
  };
  return paymentLabels[this.paymentMethod] || this.paymentMethod;
});

// Ensure virtual fields are serialized
expenseSchema.set('toJSON', { virtuals: true });
expenseSchema.set('toObject', { virtuals: true });

// ==================== INSTANCE METHODS ====================

// Method to check if user owns this expense
expenseSchema.methods.isOwnedBy = function(userId) {
  return this.user.toString() === userId.toString();
};

// Method to safely update expense (checks ownership)
expenseSchema.methods.safeUpdate = async function(userId, updateData) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this expense.');
  }
  
  Object.keys(updateData).forEach(key => {
    if (key !== 'user' && key !== '_id') {
      this[key] = updateData[key];
    }
  });
  
  return this.save();
};

// Method to soft delete expense (checks ownership)
expenseSchema.methods.safeDelete = async function(userId) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this expense.');
  }
  
  this.isActive = false;
  return this.save();
};

// Method to check if expense is pending
expenseSchema.methods.isPending = function() {
  return this.status === 'pending';
};

// Method to mark expense as paid
expenseSchema.methods.markAsPaid = function() {
  this.status = 'paid';
  return this.save();
};

// ==================== STATIC METHODS ====================

// Base query builder for user-specific queries
expenseSchema.statics.forUser = function(userId, isAdmin = false) {
  const query = this.find();
  
  if (!isAdmin) {
    query.where('user').equals(userId);
  }
  
  query.where('isActive').equals(true);
  return query;
};

// Get expenses by user (with optional admin override)
expenseSchema.statics.findByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  filter.isActive = true;
  return this.find(filter);
};

// Get single expense by ID and user (with optional admin override)
expenseSchema.statics.findByIdAndUser = function(expenseId, userId, isAdmin = false) {
  const filter = { _id: expenseId, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.findOne(filter);
};

// Get expenses by category for a user (with optional admin override)
expenseSchema.statics.getExpensesByCategory = function(userId, category, isAdmin = false) {
  const filter = { category: category, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter);
};

// Get expenses by status for a user (with optional admin override)
expenseSchema.statics.getExpensesByStatus = function(userId, status, isAdmin = false) {
  const filter = { status: status, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter);
};

// Get pending expenses (with optional admin override)
expenseSchema.statics.getPendingExpenses = function(userId, isAdmin = false) {
  const filter = { 
    status: 'pending',
    isActive: true 
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ expenseDate: 1 });
};

// Count expenses for user (with optional admin override)
expenseSchema.statics.countByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.countDocuments(filter);
};

// Get total amount for user (with optional admin override)
expenseSchema.statics.getTotalAmount = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.aggregate([
    { $match: filter },
    { $group: { _id: null, totalAmount: { $sum: '$amount' } } }
  ]);
};

// Update multiple expenses with ownership check (with optional admin override)
expenseSchema.statics.updateByUser = function(userId, conditions, updateData, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.updateMany(filter, updateData);
};

// Soft delete expenses with ownership check (with optional admin override)
expenseSchema.statics.deleteByUser = function(userId, conditions, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.updateMany(filter, { isActive: false });
};

// ==================== AGGREGATION METHODS ====================

// Get expense statistics for a user (with optional admin override)
expenseSchema.statics.getExpenseStats = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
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
        _id: '$category',
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        avgAmount: { $avg: '$amount' },
        minAmount: { $min: '$amount' },
        maxAmount: { $max: '$amount' }
      }
    },
    {
      $project: {
        category: '$_id',
        count: 1,
        totalAmount: 1,
        avgAmount: { $round: ['$avgAmount', 2] },
        minAmount: 1,
        maxAmount: 1,
        _id: 0
      }
    },
    { $sort: { totalAmount: -1 } }
  ]);
};

// Get expense statistics by payment method for a user (with optional admin override)
expenseSchema.statics.getPaymentMethodStats = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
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
        _id: '$paymentMethod',
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        avgAmount: { $avg: '$amount' }
      }
    },
    {
      $project: {
        paymentMethod: '$_id',
        count: 1,
        totalAmount: 1,
        avgAmount: { $round: ['$avgAmount', 2] },
        _id: 0
      }
    },
    { $sort: { totalAmount: -1 } }
  ]);
};

// Get monthly expense summary for a user (with optional admin override)
expenseSchema.statics.getMonthlySummary = function(userId, year, isAdmin = false) {
  const matchStage = { 
    $match: { 
      isActive: true 
    } 
  };
  
  if (!isAdmin) {
    const userObjectId = mongoose.Types.ObjectId.isValid(userId) 
      ? new mongoose.Types.ObjectId(userId)
      : new mongoose.Types.ObjectId(userId);
    
    matchStage.$match.user = userObjectId;
  }
  
  if (year) {
    const startDate = new Date(year, 0, 1);
    const endDate = new Date(year + 1, 0, 1);
    matchStage.$match.expenseDate = { $gte: startDate, $lt: endDate };
  }
  
  return this.aggregate([
    matchStage,
    {
      $group: {
        _id: {
          month: { $month: '$expenseDate' },
          year: { $year: '$expenseDate' }
        },
        totalAmount: { $sum: '$amount' },
        expenseCount: { $sum: 1 },
        avgAmount: { $avg: '$amount' }
      }
    },
    {
      $project: {
        month: '$_id.month',
        year: '$_id.year',
        totalAmount: 1,
        expenseCount: 1,
        avgAmount: { $round: ['$avgAmount', 2] },
        _id: 0
      }
    },
    { $sort: { year: 1, month: 1 } }
  ]);
};

// Get expense dashboard data for a user (with optional admin override)
expenseSchema.statics.getExpenseDashboard = function(userId, isAdmin = false) {
  const matchStage = { $match: { isActive: true } };
  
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
        categorySummary: [
          {
            $group: {
              _id: '$category',
              totalAmount: { $sum: '$amount' },
              count: { $sum: 1 }
            }
          }
        ],
        paymentMethodSummary: [
          {
            $group: {
              _id: '$paymentMethod',
              totalAmount: { $sum: '$amount' },
              count: { $sum: 1 }
            }
          }
        ],
        statusSummary: [
          {
            $group: {
              _id: '$status',
              totalAmount: { $sum: '$amount' },
              count: { $sum: 1 }
            }
          }
        ],
        overallStats: [
          {
            $group: {
              _id: null,
              totalAmount: { $sum: '$amount' },
              avgAmount: { $avg: '$amount' },
              maxAmount: { $max: '$amount' },
              minAmount: { $min: '$amount' },
              expenseCount: { $sum: 1 }
            }
          }
        ],
        recentExpenses: [
          { $sort: { expenseDate: -1 } },
          { $limit: 10 },
          {
            $project: {
              title: 1,
              amount: 1,
              category: 1,
              expenseDate: 1,
              status: 1
            }
          }
        ]
      }
    }
  ]);
};

// Search expenses for a user (with optional admin override)
expenseSchema.statics.searchExpenses = function(userId, searchTerm, isAdmin = false) {
  const filter = {
    isActive: true,
    $or: [
      { title: { $regex: searchTerm, $options: 'i' } },
      { description: { $regex: searchTerm, $options: 'i' } },
      { vendorName: { $regex: searchTerm, $options: 'i' } }
    ]
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ expenseDate: -1 });
};

// Get expenses within date range for a user (with optional admin override)
expenseSchema.statics.getExpensesByDateRange = function(userId, startDate, endDate, isAdmin = false) {
  const filter = {
    isActive: true,
    expenseDate: {
      $gte: startDate,
      $lte: endDate
    }
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ expenseDate: 1 });
};

// ==================== PRE-SAVE VALIDATIONS ====================

// Validate that expense date is not in the future
expenseSchema.pre('save', function(next) {
  if (this.expenseDate && this.expenseDate > new Date()) {
    const error = new Error('Expense date cannot be in the future');
    error.name = 'ValidationError';
    next(error);
    return;
  }
  next();
});

// ==================== QUERY MIDDLEWARE ====================

// Automatically filter by isActive: true for all queries (except explicit overrides)
expenseSchema.pre(/^find/, function(next) {
  // Only add isActive filter if it's not explicitly set
  if (this.getFilter().isActive === undefined) {
    this.where('isActive').equals(true);
  }
  next();
});

// Automatically sort by expenseDate descending for find queries
expenseSchema.pre(/^find/, function(next) {
  if (!this.options.sort) {
    this.sort({ expenseDate: -1 });
  }
  next();
});

// Automatically populate user info (optional)
expenseSchema.pre(/^find/, function(next) {
  // You can add .populate('user', 'name email') here if needed
  next();
});

module.exports = mongoose.model('Expense', expenseSchema);