const Expense = require('../models/Expense');

// ==================== SIMPLIFIED OWNERSHIP MIDDLEWARE ====================
exports.ensureExpenseOwnership = async (req, res, next) => {
  try {
    const expenseId = req.params.id;
    
    if (!expenseId) {
      return next();
    }

    // Use the model's findByIdAndUser method for proper data isolation
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    const expense = await Expense.findByIdAndUser(expenseId, userId, isAdmin);
    
    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found'
      });
    }

    req.expense = expense;
    next();
  } catch (error) {
    console.error('Expense ownership check error:', error);
    res.status(500).json({
      success: false,
      message: 'Error checking expense ownership'
    });
  }
};

// ==================== SET USER FOR NEW EXPENSES ====================
exports.setUserForExpense = (req, res, next) => {
  // Only set user for non-admin users creating new expenses
  if (req.user.role !== 'admin' && req.method === 'POST') {
    req.body.user = req.user.id;
  }
  next();
};

// ==================== REQUEST-SCOPED EXPENSE HELPER ====================
exports.expenseHelper = (req, res, next) => {
  // Attach helper methods to request
  req.expenseHelper = {
    // Get expenses for current user (with admin support)
    getExpenses: async (conditions = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.findByUser(userId, conditions, isAdmin);
    },
    
    // Get single expense with ownership check
    getExpense: async (expenseId) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.findByIdAndUser(expenseId, userId, isAdmin);
    },
    
    // Count expenses for current user
    countExpenses: async (conditions = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.countByUser(userId, conditions, isAdmin);
    },
    
    // Get total amount for current user
    getTotalAmount: async (conditions = {}) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      const result = await Expense.getTotalAmount(userId, conditions, isAdmin);
      return result[0]?.totalAmount || 0;
    },
    
    // Get pending expenses for current user
    getPendingExpenses: async () => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.getPendingExpenses(userId, isAdmin);
    },
    
    // Get expenses by category for current user
    getExpensesByCategory: async (category) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.getExpensesByCategory(userId, category, isAdmin);
    },
    
    // Get expenses by status for current user
    getExpensesByStatus: async (status) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.getExpensesByStatus(userId, status, isAdmin);
    },
    
    // Search expenses for current user
    searchExpenses: async (searchTerm) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.searchExpenses(userId, searchTerm, isAdmin);
    },
    
    // Get expenses by date range for current user
    getExpensesByDateRange: async (startDate, endDate) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.getExpensesByDateRange(userId, startDate, endDate, isAdmin);
    },
    
    // Check if user can access expense
    canAccessExpense: async (expenseId) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      
      const expense = await Expense.findByIdAndUser(expenseId, userId, isAdmin);
      return { canAccess: !!expense, expense };
    },
    
    // Get expense statistics for current user
    getExpenseStats: async () => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.getExpenseStats(userId, isAdmin);
    },
    
    // Get expense dashboard for current user
    getExpenseDashboard: async () => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.getExpenseDashboard(userId, isAdmin);
    },
    
    // Get monthly summary for current user
    getMonthlySummary: async (year) => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.getMonthlySummary(userId, year, isAdmin);
    },
    
    // Get payment method statistics for current user
    getPaymentMethodStats: async () => {
      const isAdmin = req.user.role === 'admin';
      const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
      return Expense.getPaymentMethodStats(userId, isAdmin);
    }
  };
  
  next();
};

// ==================== VALIDATE EXPENSE DATA ====================
exports.validateExpenseData = (req, res, next) => {
  const { title, amount, category, expenseDate } = req.body;

  // Only validate on POST and PUT requests
  if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH') {
    return next();
  }

  // Check required fields for creation
  if (req.method === 'POST') {
    if (!title || !amount || !category) {
      return res.status(400).json({
        success: false,
        message: 'Title, amount, and category are required fields'
      });
    }
  }

  // Validate amount if provided
  if (amount !== undefined) {
    if (typeof amount !== 'number') {
      return res.status(400).json({
        success: false,
        message: 'Amount must be a number'
      });
    }
    
    if (amount < 1) {
      return res.status(400).json({
        success: false,
        message: 'Expense amount must be at least ₹1'
      });
    }
  }

  // Validate expense date if provided
  if (expenseDate) {
    const selectedDate = new Date(expenseDate);
    
    if (isNaN(selectedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format for expense date'
      });
    }
    
    // Allow future dates for recurring expenses or planned expenses
    // Remove this validation or make it conditional based on your business logic
    // const today = new Date();
    // if (selectedDate > today) {
    //   return res.status(400).json({
    //     success: false,
    //     message: 'Expense date cannot be in the future'
    //   });
    // }
  }

  // Validate category if provided
  if (category) {
    const validCategories = [
      'staff_salary',
      'electricity',
      'water',
      'internet',
      'maintenance',
      'food_supplies',
      'rent',
      'transport',
      'miscellaneous'
    ];
    
    if (!validCategories.includes(category)) {
      return res.status(400).json({
        success: false,
        message: `Invalid category. Must be one of: ${validCategories.join(', ')}`
      });
    }
  }

  // Validate payment method if provided
  if (req.body.paymentMethod) {
    const validPaymentMethods = ['cash', 'bank_transfer', 'upi', 'card'];
    
    if (!validPaymentMethods.includes(req.body.paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: `Invalid payment method. Must be one of: ${validPaymentMethods.join(', ')}`
      });
    }
  }

  // Validate status if provided
  if (req.body.status) {
    if (!['pending', 'paid'].includes(req.body.status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be either "pending" or "paid"'
      });
    }
  }

  next();
};

// ==================== CHECK MODIFICATION PERMISSIONS ====================
exports.canModifyExpense = (req, res, next) => {
  // This middleware should be used after ensureExpenseOwnership
  if (!req.expense) {
    return res.status(400).json({
      success: false,
      message: 'Expense not found in request'
    });
  }

  // Admin can always modify
  if (req.user.role === 'admin') {
    return next();
  }

  // Regular users can only modify their own expenses
  if (!req.expense.isOwnedBy(req.user.id)) {
    return res.status(403).json({
      success: false,
      message: 'You can only modify your own expenses'
    });
  }

  next();
};

// ==================== PREVENT FUTURE DATE VALIDATION ====================
// Optional middleware to prevent future dates (use if your business requires it)
exports.preventFutureExpenseDate = (req, res, next) => {
  // Only check on POST and PUT requests
  if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH') {
    return next();
  }

  const { expenseDate } = req.body;

  if (expenseDate) {
    const selectedDate = new Date(expenseDate);
    const today = new Date();
    
    // Clear time for comparison
    selectedDate.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    
    // Check if date is in the future
    if (selectedDate > today) {
      // Check if it's a recurring expense - allow future dates for those
      if (!req.body.isRecurring) {
        return res.status(400).json({
          success: false,
          message: 'Expense date cannot be in the future for non-recurring expenses'
        });
      }
    }
  }

  next();
};

// ==================== VALIDATE RECURRING EXPENSE ====================
exports.validateRecurringExpense = (req, res, next) => {
  // Only check on POST and PUT requests
  if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH') {
    return next();
  }

  const { isRecurring, recurringInterval } = req.body;

  // If isRecurring is true, recurringInterval must be provided
  if (isRecurring === true) {
    if (!recurringInterval) {
      return res.status(400).json({
        success: false,
        message: 'Recurring interval is required for recurring expenses'
      });
    }

    // Validate recurring interval
    const validIntervals = ['daily', 'weekly', 'monthly', 'yearly'];
    if (!validIntervals.includes(recurringInterval)) {
      return res.status(400).json({
        success: false,
        message: `Invalid recurring interval. Must be one of: ${validIntervals.join(', ')}`
      });
    }
  }

  // If recurringInterval is provided, isRecurring must be true
  if (recurringInterval && isRecurring !== true) {
    return res.status(400).json({
      success: false,
      message: 'isRecurring must be true when specifying a recurring interval'
    });
  }

  next();
};

// ==================== ATTACH USER TO QUERY PARAMS ====================
exports.attachUserToQuery = (req, res, next) => {
  // For admin users, allow them to specify a userId in query params
  // For regular users, automatically attach their user ID
  if (req.user.role !== 'admin' && !req.query.userId) {
    // Clone query params to avoid mutation issues
    req.query = { ...req.query, userId: req.user.id };
  }
  
  next();
};

// ==================== SANITIZE EXPENSE INPUT ====================
exports.sanitizeExpenseInput = (req, res, next) => {
  // Only sanitize on POST, PUT, PATCH requests
  if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH') {
    return next();
  }

  // Create sanitized body
  const sanitizedBody = { ...req.body };

  // Trim string fields
  if (sanitizedBody.title) sanitizedBody.title = sanitizedBody.title.trim();
  if (sanitizedBody.description) sanitizedBody.description = sanitizedBody.description.trim();
  if (sanitizedBody.vendorName) sanitizedBody.vendorName = sanitizedBody.vendorName.trim();

  // Convert amount to number
  if (sanitizedBody.amount !== undefined) {
    sanitizedBody.amount = parseFloat(sanitizedBody.amount);
  }

  // Convert string booleans to actual booleans
  if (sanitizedBody.isRecurring !== undefined) {
    sanitizedBody.isRecurring = Boolean(sanitizedBody.isRecurring);
  }

  // Ensure status is lowercase
  if (sanitizedBody.status) {
    sanitizedBody.status = sanitizedBody.status.toLowerCase();
  }

  // Ensure category is lowercase
  if (sanitizedBody.category) {
    sanitizedBody.category = sanitizedBody.category.toLowerCase();
  }

  // Ensure payment method is lowercase
  if (sanitizedBody.paymentMethod) {
    sanitizedBody.paymentMethod = sanitizedBody.paymentMethod.toLowerCase();
  }

  // Replace body with sanitized version
  req.body = sanitizedBody;
  next();
};

// ==================== LOG EXPENSE ACTIVITY ====================
exports.logExpenseActivity = (req, res, next) => {
  // Log expense-related activities
  const originalSend = res.json;
  
  res.json = function(data) {
    // Log successful operations
    if (data.success) {
      const logData = {
        timestamp: new Date().toISOString(),
        user: req.user.id,
        method: req.method,
        path: req.path,
        expenseId: req.params.id,
        action: getExpenseAction(req.method, req.path),
        status: 'success'
      };
      
      console.log('📝 Expense Activity:', logData);
    }
    
    // Call original send
    return originalSend.call(this, data);
  };
  
  next();
};

// Helper function to determine action
function getExpenseAction(method, path) {
  if (method === 'POST') return 'create';
  if (method === 'PUT' || method === 'PATCH') return 'update';
  if (method === 'DELETE') return 'delete';
  if (method === 'GET') {
    if (path.includes('stats')) return 'view_stats';
    if (path.includes('dashboard')) return 'view_dashboard';
    if (path.includes('search')) return 'search';
    return 'view';
  }
  return 'unknown';
}

// ==================== EXPENSE RATE LIMITING (OPTIONAL) ====================
// You can use this if you want to limit expense creation/updates
const expenseRateLimit = new Map(); // userId -> {count, resetTime}

exports.rateLimitExpenseOperations = (req, res, next) => {
  // Only apply to POST, PUT, PATCH requests
  if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH') {
    return next();
  }

  const userId = req.user.id;
  const now = Date.now();
  const windowMs = 15 * 60 * 1000; // 15 minutes
  const maxRequests = 100; // Max 100 requests per 15 minutes

  // Get user's rate limit data
  let userData = expenseRateLimit.get(userId);
  
  if (!userData || now > userData.resetTime) {
    userData = {
      count: 0,
      resetTime: now + windowMs
    };
  }

  // Check if user has exceeded limit
  if (userData.count >= maxRequests) {
    const resetTime = new Date(userData.resetTime).toLocaleTimeString();
    return res.status(429).json({
      success: false,
      message: `Too many expense operations. Please try again after ${resetTime}`
    });
  }

  // Increment count
  userData.count++;
  expenseRateLimit.set(userId, userData);

  // Add headers
  res.set({
    'X-RateLimit-Limit': maxRequests,
    'X-RateLimit-Remaining': maxRequests - userData.count,
    'X-RateLimit-Reset': new Date(userData.resetTime).toISOString()
  });

  next();
};