const Expense = require('../models/Expense');
const mongoose = require('mongoose');

// ==================== CREATE EXPENSE ====================
exports.createExpense = async (req, res) => {
  try {
    const {
      title,
      amount,
      category,
      paymentMethod,
      expenseDate,
      description,
      vendorName,
      status,
      isRecurring,
      recurringInterval
    } = req.body;

    // Create expense with user data
    const expense = await Expense.create({
      title,
      amount,
      category,
      paymentMethod,
      expenseDate: expenseDate || new Date(),
      description,
      vendorName,
      status: status || 'paid',
      isRecurring: isRecurring || false,
      recurringInterval: recurringInterval || null,
      user: req.user.id
    });

    res.status(201).json({
      success: true,
      message: 'Expense created successfully',
      data: expense
    });
  } catch (error) {
    console.error('❌ Create expense error:', error);
    
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while creating expense'
    });
  }
};

// ==================== GET ALL EXPENSES ====================
exports.getAllExpenses = async (req, res) => {
  try {
    console.log('✅ [getAllExpenses] Controller called - User:', req.user.id);
    
    const { 
      page = 1, 
      limit = 10, 
      category, 
      paymentMethod, 
      status, 
      search,
      sortBy = 'expenseDate',
      sortOrder = 'desc'
    } = req.query;

    // Build filter object
    const filter = { isActive: true };
    
    // Apply user filtering
    if (req.user.role === 'admin' && req.query.userId) {
      filter.user = req.query.userId;
    } else {
      // Regular users only see their own expenses
      filter.user = req.user.id;
    }

    // Apply filters
    if (category && category !== 'all') filter.category = category;
    if (paymentMethod && paymentMethod !== 'all') filter.paymentMethod = paymentMethod;
    if (status && status !== 'all') filter.status = status;
    
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { vendorName: { $regex: search, $options: 'i' } }
      ];
    }

    console.log('✅ Filter:', JSON.stringify(filter));

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Sort configuration
    const sortConfig = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

    // Query using model's findByUser method
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const expenses = await Expense.findByUser(userId, filter, isAdmin)
      .sort(sortConfig)
      .skip(skip)
      .limit(limitNum);

    const totalExpenses = await Expense.countByUser(userId, filter, isAdmin);
    const totalPages = Math.ceil(totalExpenses / limitNum);

    console.log(`✅ Found ${expenses.length} expenses`);

    res.status(200).json({
      success: true,
      data: {
        expenses,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalExpenses,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });
  } catch (error) {
    console.error('❌ [getAllExpenses] ERROR:', error.message);
    console.error('❌ Error stack:', error.stack);
    
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching expenses'
    });
  }
};

// ==================== GET SINGLE EXPENSE ====================
exports.getSingleExpense = async (req, res) => {
  try {
    const expenseId = req.params.id;
    
    console.log('🟡 [getSingleExpense] Called with ID:', expenseId);
    
    // Validate the ID
    if (!expenseId || expenseId === 'expenses') {
      console.log('⚠️ Invalid expense ID detected:', expenseId);
      return res.status(400).json({
        success: false,
        message: 'Invalid expense ID. Please provide a valid expense ID.'
      });
    }
    
    // Check if it's a valid MongoDB ObjectId
    if (!mongoose.Types.ObjectId.isValid(expenseId)) {
      console.log('⚠️ Invalid ObjectId format:', expenseId);
      return res.status(400).json({
        success: false,
        message: 'Invalid expense ID format. Expense ID must be a valid MongoDB ObjectId.'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    console.log('🟡 Looking for expense:', expenseId, 'for user:', userId, 'isAdmin:', isAdmin);
    
    // Use model's findByIdAndUser method
    const expense = await Expense.findByIdAndUser(expenseId, userId, isAdmin);
    
    if (!expense) {
      console.log('⚠️ Expense not found or access denied');
      return res.status(404).json({
        success: false,
        message: 'Expense not found or access denied'
      });
    }
    
    console.log('✅ Expense found:', expense.title);
    
    res.status(200).json({
      success: true,
      data: expense
    });
  } catch (error) {
    console.error('❌ [getSingleExpense] ERROR:', error.message);
    console.error('❌ Error stack:', error.stack);
    
    // Handle CastError specifically
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid expense ID format'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching expense'
    });
  }
};

// ==================== UPDATE EXPENSE ====================
exports.updateExpense = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    // Get expense using model method
    const expense = await Expense.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found or access denied'
      });
    }

    // Use safeUpdate method from model (checks ownership)
    const updatedExpense = await expense.safeUpdate(userId, req.body);
    
    res.status(200).json({
      success: true,
      message: 'Expense updated successfully',
      data: updatedExpense
    });
  } catch (error) {
    console.error('Update expense error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }
    
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while updating expense'
    });
  }
};

// ==================== DELETE EXPENSE ====================
exports.deleteExpense = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    // Get expense using model method
    const expense = await Expense.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found or access denied'
      });
    }

    // Use safeDelete method from model (checks ownership)
    await expense.safeDelete(userId);

    res.status(200).json({
      success: true,
      message: 'Expense deleted successfully'
    });
  } catch (error) {
    console.error('Delete expense error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while deleting expense'
    });
  }
};

// ==================== GET EXPENSE STATISTICS ====================
exports.getExpenseStats = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's aggregation methods
    const [expenseStats, paymentMethodStats, monthlySummary] = await Promise.all([
      Expense.getExpenseStats(userId, isAdmin),
      Expense.getPaymentMethodStats(userId, isAdmin),
      Expense.getMonthlySummary(userId, new Date().getFullYear(), isAdmin)
    ]);

    // Get total counts
    const totalExpenses = await Expense.countByUser(userId, {}, isAdmin);
    const totalAmountResult = await Expense.getTotalAmount(userId, {}, isAdmin);
    const totalAmount = totalAmountResult[0]?.totalAmount || 0;

    const pendingExpenses = await Expense.countByUser(userId, { status: 'pending' }, isAdmin);
    const paidExpenses = await Expense.countByUser(userId, { status: 'paid' }, isAdmin);

    // Calculate averages
    const avgExpenseAmount = totalExpenses > 0 ? (totalAmount / totalExpenses).toFixed(2) : 0;

    // Format stats
    const formattedStats = {
      summary: {
        totalExpenses,
        totalAmount: parseFloat(totalAmount.toFixed(2)),
        pendingExpenses,
        paidExpenses,
        avgExpenseAmount: parseFloat(avgExpenseAmount),
        paymentCompletionRate: totalExpenses > 0 ? ((paidExpenses / totalExpenses) * 100).toFixed(2) : 0
      },
      categoryBreakdown: expenseStats.reduce((acc, stat) => {
        acc[stat.category] = {
          count: stat.count,
          totalAmount: stat.totalAmount,
          avgAmount: stat.avgAmount,
          minAmount: stat.minAmount,
          maxAmount: stat.maxAmount
        };
        return acc;
      }, {}),
      paymentMethodBreakdown: paymentMethodStats.reduce((acc, stat) => {
        acc[stat.paymentMethod] = {
          count: stat.count,
          totalAmount: stat.totalAmount,
          avgAmount: stat.avgAmount
        };
        return acc;
      }, {}),
      monthlySummary: monthlySummary
    };

    res.status(200).json({
      success: true,
      data: formattedStats
    });
  } catch (error) {
    console.error('Get expense stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching expense statistics'
    });
  }
};

// ==================== BULK UPDATE EXPENSE STATUS ====================
exports.bulkUpdateExpenseStatus = async (req, res) => {
  try {
    const { expenseIds, status } = req.body;

    if (!expenseIds || !Array.isArray(expenseIds) || expenseIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Expense IDs array is required'
      });
    }

    if (!status || !['pending', 'paid'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Valid status is required (pending or paid)'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const result = await Expense.updateByUser(
      userId,
      { _id: { $in: expenseIds } },
      { status: status },
      isAdmin
    );

    res.status(200).json({
      success: true,
      message: `Status updated for ${result.modifiedCount} expenses`,
      data: {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
      }
    });
  } catch (error) {
    console.error('Bulk update expense status error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while bulk updating expense status'
    });
  }
};

// ==================== UPDATE EXPENSE STATUS ====================
exports.updateExpenseStatus = async (req, res) => {
  try {
    const { status } = req.body;
    
    if (!status || !['pending', 'paid'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Valid status is required (pending or paid)'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    // Get expense using model method
    const expense = await Expense.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found or access denied'
      });
    }

    // Use safeUpdate method
    await expense.safeUpdate(userId, { status });

    res.status(200).json({
      success: true,
      message: `Expense status updated to ${status} successfully`,
      data: expense
    });
  } catch (error) {
    console.error('Update expense status error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while updating expense status'
    });
  }
};

// ==================== GET PENDING EXPENSES ====================
exports.getPendingExpenses = async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getPendingExpenses method
    const pendingExpenses = await Expense.getPendingExpenses(userId, isAdmin);

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Apply pagination manually since model method returns all
    const paginatedExpenses = pendingExpenses.slice(skip, skip + limitNum);
    const totalPendingExpenses = pendingExpenses.length;
    const totalPages = Math.ceil(totalPendingExpenses / limitNum);

    // Calculate total pending amount
    const totalPendingAmount = pendingExpenses.reduce((sum, expense) => sum + expense.amount, 0);

    res.status(200).json({
      success: true,
      data: {
        pendingExpenses: paginatedExpenses,
        summary: {
          totalPending: totalPendingExpenses,
          totalPendingAmount: parseFloat(totalPendingAmount.toFixed(2)),
          avgPendingAmount: totalPendingExpenses > 0 ? 
            parseFloat((totalPendingAmount / totalPendingExpenses).toFixed(2)) : 0
        },
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalPendingExpenses,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });
  } catch (error) {
    console.error('Get pending expenses error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching pending expenses'
    });
  }
};

// ==================== GET EXPENSES BY CATEGORY ====================
exports.getExpensesByCategory = async (req, res) => {
  try {
    const { category } = req.params;

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getExpensesByCategory method
    const expenses = await Expense.getExpensesByCategory(userId, category, isAdmin);

    // Calculate category statistics
    const totalAmount = expenses.reduce((sum, expense) => sum + expense.amount, 0);
    const avgAmount = expenses.length > 0 ? (totalAmount / expenses.length).toFixed(2) : 0;

    res.status(200).json({
      success: true,
      data: {
        category,
        expenses,
        statistics: {
          count: expenses.length,
          totalAmount: parseFloat(totalAmount.toFixed(2)),
          averageAmount: parseFloat(avgAmount),
          minAmount: expenses.length > 0 ? Math.min(...expenses.map(e => e.amount)) : 0,
          maxAmount: expenses.length > 0 ? Math.max(...expenses.map(e => e.amount)) : 0
        }
      }
    });
  } catch (error) {
    console.error('Get expenses by category error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching expenses by category'
    });
  }
};

// ==================== GET EXPENSE DASHBOARD ====================
exports.getExpenseDashboard = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getExpenseDashboard method
    const dashboardData = await Expense.getExpenseDashboard(userId, isAdmin);
    
    if (!dashboardData || dashboardData.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          totalExpenses: 0,
          totalAmount: 0,
          avgExpenseAmount: 0,
          categorySummary: {},
          paymentMethodSummary: {},
          statusSummary: {},
          recentExpenses: []
        }
      });
    }

    const dashboard = dashboardData[0];
    
    // Process dashboard data
    const categorySummary = dashboard.categorySummary.reduce((acc, item) => {
      acc[item._id] = {
        totalAmount: item.totalAmount,
        count: item.count,
        percentage: 0 // Will calculate after we have total
      };
      return acc;
    }, {});

    const paymentMethodSummary = dashboard.paymentMethodSummary.reduce((acc, item) => {
      acc[item._id] = {
        totalAmount: item.totalAmount,
        count: item.count
      };
      return acc;
    }, {});

    const statusSummary = dashboard.statusSummary.reduce((acc, item) => {
      acc[item._id] = {
        totalAmount: item.totalAmount,
        count: item.count
      };
      return acc;
    }, {});

    const overallStats = dashboard.overallStats[0] || {};
    const recentExpenses = dashboard.recentExpenses || [];

    const totalAmount = overallStats.totalAmount || 0;
    const totalExpenses = overallStats.expenseCount || 0;

    // Calculate percentages for categories
    Object.keys(categorySummary).forEach(category => {
      if (totalAmount > 0) {
        categorySummary[category].percentage = parseFloat(
          ((categorySummary[category].totalAmount / totalAmount) * 100).toFixed(2)
        );
      }
    });

    // Calculate payment completion rate
    const paidAmount = statusSummary.paid?.totalAmount || 0;
    const pendingAmount = statusSummary.pending?.totalAmount || 0;
    const paymentCompletionRate = totalAmount > 0 ? 
      parseFloat(((paidAmount / totalAmount) * 100).toFixed(2)) : 0;

    res.status(200).json({
      success: true,
      data: {
        totalExpenses,
        totalAmount: parseFloat(totalAmount.toFixed(2)),
        avgExpenseAmount: overallStats.avgAmount ? 
          parseFloat(overallStats.avgAmount.toFixed(2)) : 0,
        maxExpenseAmount: overallStats.maxAmount || 0,
        minExpenseAmount: overallStats.minAmount || 0,
        paymentCompletionRate,
        categorySummary,
        paymentMethodSummary,
        statusSummary,
        recentExpenses
      }
    });
  } catch (error) {
    console.error('Get expense dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching expense dashboard'
    });
  }
};

// ==================== BULK DELETE EXPENSES ====================
exports.bulkDeleteExpenses = async (req, res) => {
  try {
    const { expenseIds } = req.body;

    if (!expenseIds || !Array.isArray(expenseIds) || expenseIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Expense IDs array is required'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    const result = await Expense.deleteByUser(
      userId,
      { _id: { $in: expenseIds } },
      isAdmin
    );

    res.status(200).json({
      success: true,
      message: `Deleted ${result.modifiedCount} expenses`,
      data: {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
      }
    });
  } catch (error) {
    console.error('Bulk delete expenses error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while bulk deleting expenses'
    });
  }
};

// ==================== GET EXPENSES BY DATE RANGE ====================
exports.getExpensesByDateRange = async (req, res) => {
  try {
    const { startDate, endDate, page = 1, limit = 10 } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required'
      });
    }

    // Parse dates
    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999); // End of the day

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's getExpensesByDateRange method
    const expenses = await Expense.getExpensesByDateRange(userId, start, end, isAdmin);

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const paginatedExpenses = expenses.slice(skip, skip + limitNum);
    const totalExpenses = expenses.length;
    const totalPages = Math.ceil(totalExpenses / limitNum);

    // Calculate statistics
    const totalAmount = expenses.reduce((sum, expense) => sum + expense.amount, 0);
    const avgAmount = totalExpenses > 0 ? (totalAmount / totalExpenses).toFixed(2) : 0;

    res.status(200).json({
      success: true,
      data: {
        expenses: paginatedExpenses,
        statistics: {
          totalExpenses,
          totalAmount: parseFloat(totalAmount.toFixed(2)),
          averageAmount: parseFloat(avgAmount),
          periodStart: start.toISOString().split('T')[0],
          periodEnd: end.toISOString().split('T')[0]
        },
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalExpenses,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });
  } catch (error) {
    console.error('Get expenses by date range error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching expenses by date range'
    });
  }
};

// ==================== SEARCH EXPENSES ====================
exports.searchExpenses = async (req, res) => {
  try {
    const { q: searchTerm, page = 1, limit = 10 } = req.query;

    if (!searchTerm || searchTerm.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Search term is required'
      });
    }

    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;

    // Use model's searchExpenses method
    const expenses = await Expense.searchExpenses(userId, searchTerm.trim(), isAdmin);

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const paginatedExpenses = expenses.slice(skip, skip + limitNum);
    const totalExpenses = expenses.length;
    const totalPages = Math.ceil(totalExpenses / limitNum);

    res.status(200).json({
      success: true,
      data: {
        searchTerm: searchTerm.trim(),
        expenses: paginatedExpenses,
        count: totalExpenses,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalExpenses,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });
  } catch (error) {
    console.error('Search expenses error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while searching expenses'
    });
  }
};

// ==================== MARK EXPENSE AS PAID ====================
exports.markExpenseAsPaid = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const userId = isAdmin && req.query.userId ? req.query.userId : req.user.id;
    
    // Get expense using model method
    const expense = await Expense.findByIdAndUser(
      req.params.id,
      userId,
      isAdmin
    );
    
    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found or access denied'
      });
    }

    // Check if expense is already paid
    if (expense.status === 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Expense is already marked as paid'
      });
    }

    // Use markAsPaid instance method
    await expense.markAsPaid();

    res.status(200).json({
      success: true,
      message: 'Expense marked as paid successfully',
      data: expense
    });
  } catch (error) {
    console.error('Mark expense as paid error:', error);
    
    if (error.message.includes('Access denied')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while marking expense as paid'
    });
  }
};