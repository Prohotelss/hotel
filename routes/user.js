const express = require('express');
const {
  getAllUsers,
  getSingleUser,
  updateUserAccess,
  updateProfile,
  deleteUser,
  getUserStats,
  updateUserRole,
  bulkUpdateUserAccess,
  searchUsers
} = require('../controllers/userController');
const { isAuthenticatedUser, isEmailVerified, authorizeRoles, ensureOwnData } = require('../middleware/auth');

const router = express.Router();

// Admin routes
router.get('/admin/users', isAuthenticatedUser, isEmailVerified, authorizeRoles('admin'), getAllUsers);
router.get('/admin/users/stats', isAuthenticatedUser, isEmailVerified, authorizeRoles('admin'), getUserStats);
router.get('/admin/users/:id', isAuthenticatedUser, isEmailVerified, authorizeRoles('admin'), getSingleUser);
router.put('/admin/users/:id/access', isAuthenticatedUser, isEmailVerified, authorizeRoles('admin'), updateUserAccess);
router.put('/admin/users/:id/role', isAuthenticatedUser, isEmailVerified, authorizeRoles('admin'), updateUserRole);
router.post('/admin/users/bulk-access', isAuthenticatedUser, isEmailVerified, authorizeRoles('admin'), bulkUpdateUserAccess);
router.get('/admin/users/search/all', isAuthenticatedUser, isEmailVerified, authorizeRoles('admin'), searchUsers);
router.delete('/admin/users/:id', isAuthenticatedUser, isEmailVerified, authorizeRoles('admin'), deleteUser);

// User routes
router.get('/users/me', isAuthenticatedUser, isEmailVerified, getSingleUser);
router.get('/users/:id', isAuthenticatedUser, isEmailVerified, ensureOwnData, getSingleUser);
router.put('/profile', isAuthenticatedUser, isEmailVerified, updateProfile);

module.exports = router;