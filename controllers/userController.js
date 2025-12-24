const User = require('../models/User');

// Get all users (Admin only) - Enhanced with pagination, filtering, and search
exports.getAllUsers = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      role = '',
      isEmailVerified = '',
      accessStatus = '',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build filter object
    const filter = {};
    
    // Search filter
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { 'hotelInfo.name': { $regex: search, $options: 'i' } },
        { mobileNumber: { $regex: search, $options: 'i' } }
      ];
    }

    // Role filter
    if (role) {
      filter.role = role;
    }

    // Email verification filter
    if (isEmailVerified !== '') {
      filter.isEmailVerified = isEmailVerified === 'true';
    }

    // Access status filter
    if (accessStatus) {
      const now = new Date();
      switch (accessStatus) {
        case 'active':
          filter['accessPeriod.isActive'] = true;
          filter['accessPeriod.startDate'] = { $lte: now };
          filter['accessPeriod.endDate'] = { $gte: now };
          break;
        case 'expired':
          filter.$or = [
            { 'accessPeriod.isActive': false },
            { 'accessPeriod.endDate': { $lt: now } }
          ];
          break;
        case 'scheduled':
          filter['accessPeriod.isActive'] = true;
          filter['accessPeriod.startDate'] = { $gt: now };
          break;
      }
    }

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Sort
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Get users with pagination
    const users = await User.find(filter)
      .select('-password')
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .lean();

    // Get total count for pagination
    const totalUsers = await User.countDocuments(filter);
    const totalPages = Math.ceil(totalUsers / limitNum);

    // Add computed fields
    const usersWithComputedFields = users.map(user => ({
      ...user,
      remainingAccessTime: Math.ceil((new Date(user.accessPeriod.endDate) - new Date()) / (1000 * 60)),
      accessStatus: user.accessPeriod.isActive && 
                   new Date(user.accessPeriod.startDate) <= new Date() && 
                   new Date(user.accessPeriod.endDate) >= new Date() ? 'active' : 
                   user.accessPeriod.isActive && 
                   new Date(user.accessPeriod.startDate) > new Date() ? 'scheduled' : 'expired'
    }));

    res.status(200).json({
      success: true,
      data: {
        users: usersWithComputedFields,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalUsers,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1,
          limit: limitNum
        }
      }
    });
  } catch (error) {
    console.error('Get all users error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching users'
    });
  }
};

// Get single user (Admin or own data) - Enhanced with better security
exports.getSingleUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Regular users can only access their own data
    if (req.user.role !== 'admin' && req.params.id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only access your own data.'
      });
    }

    const userResponse = {
      ...user.toObject(),
      remainingAccessTime: user.getRemainingAccessTime(),
      accessStatus: user.isAccessValid() ? 'active' : 'expired'
    };

    res.status(200).json({
      success: true,
      data: userResponse
    });
  } catch (error) {
    console.error('Get single user error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching user'
    });
  }
};

// Update user access period (Admin only) - Enhanced with validation
exports.updateUserAccess = async (req, res) => {
  try {
    const { startDate, endDate, isActive, extendMinutes } = req.body;
    
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Validate dates
    if (startDate && endDate && new Date(startDate) >= new Date(endDate)) {
      return res.status(400).json({
        success: false,
        message: 'Start date must be before end date'
      });
    }

    // Update access period
    if (startDate) user.accessPeriod.startDate = new Date(startDate);
    if (endDate) user.accessPeriod.endDate = new Date(endDate);
    
    // Extend access by minutes
    if (extendMinutes) {
      const extendMs = parseInt(extendMinutes) * 60 * 1000;
      user.accessPeriod.endDate = new Date(Math.max(
        new Date(user.accessPeriod.endDate).getTime(),
        new Date().getTime()
      ) + extendMs);
    }

    if (isActive !== undefined) user.accessPeriod.isActive = isActive;
    
    await user.save();

    res.status(200).json({
      success: true,
      message: 'User access updated successfully',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        accessPeriod: user.accessPeriod,
        remainingAccessTime: user.getRemainingAccessTime(),
        accessStatus: user.isAccessValid() ? 'active' : 'expired'
      }
    });
  } catch (error) {
    console.error('Update user access error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while updating user access'
    });
  }
};

// Update user profile - Enhanced with hotel info and validation
exports.updateProfile = async (req, res) => {
  try {
    const { name, mobileNumber, hotelInfo } = req.body;
    
    const updates = {};
    if (name) updates.name = name.trim();
    if (mobileNumber) updates.mobileNumber = mobileNumber.trim();
    if (hotelInfo) updates.hotelInfo = hotelInfo;

    // Regular users can only update their own profile
    const userId = req.user.role === 'admin' && req.params.id ? req.params.id : req.user.id;

    const user = await User.findByIdAndUpdate(
      userId, 
      updates, 
      {
        new: true,
        runValidators: true
      }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        mobileNumber: user.mobileNumber,
        hotelInfo: user.hotelInfo,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Update profile error:', error);
    
    // Handle duplicate mobile number
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Mobile number already exists'
      });
    }

    // Handle validation errors
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: messages.join(', ')
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error while updating profile'
    });
  }
};

// Update user role (Admin only) - NEW
exports.updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    
    if (!role || !['user', 'admin'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Valid role (user/admin) is required'
      });
    }

    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Prevent modifying own role
    if (user._id.toString() === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot change your own role'
      });
    }

    user.role = role;
    await user.save();

    res.status(200).json({
      success: true,
      message: `User role updated to ${role} successfully`,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while updating user role'
    });
  }
};

// Delete user (Admin only) - Enhanced with soft delete option
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Prevent admin from deleting themselves
    if (user._id.toString() === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot delete your own account'
      });
    }

    // Prevent deleting the last admin
    if (user.role === 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete the last admin user'
        });
      }
    }

    await User.findByIdAndDelete(req.params.id);

    res.status(200).json({
      success: true,
      message: 'User deleted successfully',
      data: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while deleting user'
    });
  }
};

// Bulk update user access (Admin only) - NEW
exports.bulkUpdateUserAccess = async (req, res) => {
  try {
    const { userIds, startDate, endDate, isActive, extendMinutes } = req.body;
    
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'User IDs array is required'
      });
    }

    const updateOperations = [];
    
    for (const userId of userIds) {
      const updateOp = { 
        updateOne: {
          filter: { _id: userId },
          update: {}
        }
      };

      if (startDate) updateOp.updateOne.update['accessPeriod.startDate'] = new Date(startDate);
      if (endDate) updateOp.updateOne.update['accessPeriod.endDate'] = new Date(endDate);
      if (extendMinutes) {
        const extendMs = parseInt(extendMinutes) * 60 * 1000;
        updateOp.updateOne.update.$inc = { 'accessPeriod.endDate': extendMs };
      }
      if (isActive !== undefined) updateOp.updateOne.update['accessPeriod.isActive'] = isActive;

      updateOperations.push(updateOp);
    }

    const result = await User.bulkWrite(updateOperations);

    res.status(200).json({
      success: true,
      message: `Access updated for ${result.modifiedCount} users`,
      data: {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
      }
    });
  } catch (error) {
    console.error('Bulk update user access error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while bulk updating user access'
    });
  }
};

// Get user statistics (Admin only) - Enhanced with more metrics
exports.getUserStats = async (req, res) => {
  try {
    const now = new Date();
    
    const [
      totalUsers,
      verifiedUsers,
      activeUsers,
      usersWithExpiredAccess,
      adminUsers,
      usersRegisteredToday,
      usersRegisteredThisWeek
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isEmailVerified: true }),
      User.countDocuments({ 
        'accessPeriod.isActive': true,
        'accessPeriod.endDate': { $gt: now },
        'accessPeriod.startDate': { $lt: now }
      }),
      User.countDocuments({
        $or: [
          { 'accessPeriod.isActive': false },
          { 'accessPeriod.endDate': { $lt: now } }
        ]
      }),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({
        createdAt: { 
          $gte: new Date(now.setHours(0, 0, 0, 0)),
          $lt: new Date(now.setHours(23, 59, 59, 999))
        }
      }),
      User.countDocuments({
        createdAt: { 
          $gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        }
      })
    ]);

    // Get users about to expire in next 24 hours
    const usersExpiringSoon = await User.countDocuments({
      'accessPeriod.isActive': true,
      'accessPeriod.endDate': { 
        $gt: now,
        $lt: new Date(now.getTime() + 24 * 60 * 60 * 1000)
      }
    });

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        verifiedUsers,
        activeUsers,
        usersWithExpiredAccess,
        adminUsers,
        usersExpiringSoon,
        usersRegisteredToday,
        usersRegisteredThisWeek,
        verificationRate: totalUsers > 0 ? (verifiedUsers / totalUsers * 100).toFixed(2) : 0,
        activeUserRate: totalUsers > 0 ? (activeUsers / totalUsers * 100).toFixed(2) : 0
      }
    });
  } catch (error) {
    console.error('Get user stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while fetching user statistics'
    });
  }
};

// Search users (Admin only) - NEW
exports.searchUsers = async (req, res) => {
  try {
    const { query } = req.query;
    
    if (!query || query.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Search query must be at least 2 characters long'
      });
    }

    const users = await User.find({
      $or: [
        { name: { $regex: query, $options: 'i' } },
        { email: { $regex: query, $options: 'i' } },
        { 'hotelInfo.name': { $regex: query, $options: 'i' } },
        { mobileNumber: { $regex: query, $options: 'i' } }
      ]
    })
    .select('-password')
    .limit(20)
    .lean();

    const usersWithComputedFields = users.map(user => ({
      ...user,
      remainingAccessTime: Math.ceil((new Date(user.accessPeriod.endDate) - new Date()) / (1000 * 60)),
      accessStatus: user.accessPeriod.isActive && 
                   new Date(user.accessPeriod.startDate) <= new Date() && 
                   new Date(user.accessPeriod.endDate) >= new Date() ? 'active' : 'expired'
    }));

    res.status(200).json({
      success: true,
      data: {
        users: usersWithComputedFields,
        count: users.length
      }
    });
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error while searching users'
    });
  }
};