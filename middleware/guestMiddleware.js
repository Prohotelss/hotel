const Guest = require('../models/Guest');

// Middleware to ensure user can only access their own guests
exports.ensureGuestOwnership = async (req, res, next) => {
  try {
    const guestId = req.params.id;
    
    if (!guestId) {
      return next();
    }

    const guest = await Guest.findById(guestId);
    
    if (!guest) {
      return res.status(404).json({
        success: false,
        message: 'Guest not found'
      });
    }

    // Admin can access all guests
    if (req.user.role === 'admin') {
      req.guest = guest;
      return next();
    }

    // Regular users can only access their own guests
    if (guest.user.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only manage your own guests.'
      });
    }

    req.guest = guest;
    next();
  } catch (error) {
    console.error('Guest ownership check error:', error);
    res.status(500).json({
      success: false,
      message: 'Error checking guest ownership'
    });
  }
};

// Middleware to automatically filter guests by user
exports.autoFilterUserGuests = (req, res, next) => {
  // Only apply to non-admin users
  if (req.user.role !== 'admin') {
    // Store original find function
    const originalFind = Guest.find;
    const originalFindOne = Guest.findOne;
    const originalFindById = Guest.findById;
    const originalCountDocuments = Guest.countDocuments;

    // Override methods to automatically filter by user ID
    Guest.find = function(conditions = {}) {
      conditions.user = req.user.id;
      conditions.isActive = true;
      return originalFind.call(this, conditions);
    };

    Guest.findOne = function(conditions = {}) {
      conditions.user = req.user.id;
      conditions.isActive = true;
      return originalFindOne.call(this, conditions);
    };

    Guest.findById = function(id, projection) {
      return originalFindOne.call(this, { 
        _id: id, 
        user: req.user.id, 
        isActive: true 
      }, projection);
    };

    Guest.countDocuments = function(conditions = {}) {
      conditions.user = req.user.id;
      conditions.isActive = true;
      return originalCountDocuments.call(this, conditions);
    };

    // Restore original methods after request is processed
    res.on('finish', () => {
      Guest.find = originalFind;
      Guest.findOne = originalFindOne;
      Guest.findById = originalFindById;
      Guest.countDocuments = originalCountDocuments;
    });
  }
  
  next();
};

// Middleware to set user ID for new guests
exports.setUserForGuest = (req, res, next) => {
  // Only set user for non-admin users creating new guests
  if (req.user.role !== 'admin' && req.method === 'POST') {
    req.body.user = req.user.id;
  }
  next();
};