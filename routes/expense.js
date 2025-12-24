const express = require('express');
const {
  // Create
  createExpense,
  
  // Read
  getAllExpenses,
  getSingleExpense,
  getPendingExpenses,
  getExpensesByCategory,
  getExpensesByDateRange,
  searchExpenses,
  
  // Update
  updateExpense,
  updateExpenseStatus,
  bulkUpdateExpenseStatus,
  markExpenseAsPaid,
  
  // Delete
  deleteExpense,
  bulkDeleteExpenses,
  
  // Stats and Dashboard
  getExpenseStats,
  getExpenseDashboard
} = require('../controllers/expenseController');
const { 
  isAuthenticatedUser, 
  isEmailVerified 
} = require('../middleware/auth');
const {
  setUserForExpense,
  expenseHelper,
  validateExpenseData,
  sanitizeExpenseInput,
  attachUserToQuery
} = require('../middleware/expenseMiddleware');

const router = express.Router();

// Apply authentication and expense helper middleware
router.use(isAuthenticatedUser, isEmailVerified, expenseHelper);

// ==================== EXPENSE ROUTES ====================

// GET Routes - Specific first
router.get('/', attachUserToQuery, getAllExpenses);                    // GET /api/expenses
router.get('/stats', attachUserToQuery, getExpenseStats);              // GET /api/expenses/stats
router.get('/dashboard', attachUserToQuery, getExpenseDashboard);      // GET /api/expenses/dashboard
router.get('/pending', attachUserToQuery, getPendingExpenses);         // GET /api/expenses/pending
router.get('/category/:category', attachUserToQuery, getExpensesByCategory); // GET /api/expenses/category/:category
router.get('/date-range', attachUserToQuery, getExpensesByDateRange);  // GET /api/expenses/date-range
router.get('/search', attachUserToQuery, searchExpenses);              // GET /api/expenses/search
router.get('/:id/paid', attachUserToQuery, markExpenseAsPaid);         // PUT /api/expenses/:id/paid (special route before parameter)

// POST Routes
router.post('/', setUserForExpense, sanitizeExpenseInput, validateExpenseData, createExpense); // POST /api/expenses
router.post('/bulk-status', sanitizeExpenseInput, bulkUpdateExpenseStatus); // POST /api/expenses/bulk-status
router.post('/bulk-delete', bulkDeleteExpenses);                         // POST /api/expenses/bulk-delete

// Parameter Routes - MUST BE LAST
router.get('/:id', attachUserToQuery, getSingleExpense);                 // GET /api/expenses/:id
router.put('/:id', attachUserToQuery, sanitizeExpenseInput, validateExpenseData, updateExpense); // PUT /api/expenses/:id
router.put('/:id/status', attachUserToQuery, sanitizeExpenseInput, updateExpenseStatus); // PUT /api/expenses/:id/status
router.delete('/:id', attachUserToQuery, deleteExpense);                // DELETE /api/expenses/:id

module.exports = router;