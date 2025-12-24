const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Check if user is authenticated
exports.isAuthenticatedUser = async (req, res, next) => {
  try {
    let token;

    // Check for token in header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }
    // Check for token in cookies
    else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Please login to access this resource'
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Get user from database with password (for access validation)
    req.user = await User.findById(decoded.id).select('+password');

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'User not found or token is invalid'
      });
    }

    // Check if access period is valid
    if (!req.user.isAccessValid()) {
      return res.status(403).json({
        success: false,
        message: 'Your access period has expired. Please contact administrator.'
      });
    }

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid token or session expired'
    });
  }
};

// Check if email is verified
exports.isEmailVerified = (req, res, next) => {
  if (!req.user.isEmailVerified) {
    return res.status(403).json({
      success: false,
      message: 'Please verify your email address to access this resource'
    });
  }
  next();
};

// Authorize roles
exports.authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role (${req.user.role}) is not allowed to access this resource`
      });
    }
    next();
  };
};

// Enhanced: Ensure user can only access their own data
exports.ensureOwnData = (req, res, next) => {
  // If user is admin, allow access to all data
  if (req.user.role === 'admin') {
    return next();
  }

  // For regular users, ensure they can only access their own data
  const requestedUserId = req.params.id || req.params.userId || req.body.userId;
  
  if (requestedUserId && requestedUserId !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. You can only access your own data.'
    });
  }

  // If no specific user ID is requested, assume it's for the current user
  if (!requestedUserId) {
    req.params.id = req.user._id.toString();
  }

  next();
};

// NEW: Middleware to automatically filter database queries
exports.autoFilterUserData = (model) => {
  return async (req, res, next) => {
    // Only apply to non-admin users
    if (req.user.role !== 'admin') {
      // Store original find function
      const originalFind = model.find;
      const originalFindOne = model.findOne;
      const originalFindById = model.findById;

      // Override find method to automatically filter by user ID
      model.find = function(conditions = {}) {
        conditions.user = req.user._id;
        return originalFind.call(this, conditions);
      };

      // Override findOne method
      model.findOne = function(conditions = {}) {
        conditions.user = req.user._id;
        return originalFindOne.call(this, conditions);
      };

      // Override findById method
      model.findById = function(id, projection) {
        return originalFindOne.call(this, { _id: id, user: req.user._id }, projection);
      };

      // Restore original methods after request is processed
      res.on('finish', () => {
        model.find = originalFind;
        model.findOne = originalFindOne;
        model.findById = originalFindById;
      });
    }
    next();
  };
};

// NEW: Middleware for resource ownership check
exports.checkResourceOwnership = (modelName) => {
  return async (req, res, next) => {
    try {
      const model = require(`../models/${modelName}`);
      const resourceId = req.params.id;
      
      if (!resourceId) {
        return next();
      }

      const resource = await model.findById(resourceId);
      
      if (!resource) {
        return res.status(404).json({
          success: false,
          message: 'Resource not found'
        });
      }

      // Admin can access all resources
      if (req.user.role === 'admin') {
        req.resource = resource;
        return next();
      }

      // Check if resource belongs to the user
      if (resource.user && resource.user.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You do not own this resource.'
        });
      }

      // If resource has userId field instead of user field
      if (resource.userId && resource.userId.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You do not own this resource.'
        });
      }

      req.resource = resource;
      next();
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: 'Error checking resource ownership'
      });
    }
  };
};

// NEW: Middleware to set user ID in request body for new resources
exports.setUserForResource = (req, res, next) => {
  // Only set user for non-admin users creating new resources
  if (req.user.role !== 'admin' && req.method === 'POST') {
    req.body.user = req.user._id;
  }
  next();
};

// NEW: Middleware to validate user access for specific actions
exports.validateUserAccess = (action) => {
  return (req, res, next) => {
    if (req.user.role === 'admin') {
      return next();
    }

    switch (action) {
      case 'read_own_data':
        // Regular users can only read their own data
        if (req.params.id && req.params.id !== req.user._id.toString()) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. You can only read your own data.'
          });
        }
        break;

      case 'update_own_data':
        // Regular users can only update their own data
        if (req.params.id && req.params.id !== req.user._id.toString()) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. You can only update your own data.'
          });
        }
        break;

      case 'delete_own_data':
        // Regular users can only delete their own data
        if (req.params.id && req.params.id !== req.user._id.toString()) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. You can only delete your own data.'
          });
        }
        break;

      default:
        return res.status(403).json({
          success: false,
          message: 'Access denied for this action.'
        });
    }

    next();
  };
};