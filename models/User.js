const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const validator = require("validator");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, "Please enter your name"],
    maxlength: [50, "Name cannot exceed 50 characters"],
    trim: true,
  },
  email: {
    type: String,
    required: [true, "Please enter your email"],
    unique: true,
    validate: [validator.isEmail, "Please enter valid email address"],
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: [true, "Please enter your password"],
    minlength: [6, "Password must be at least 6 characters"],
    select: false,
  },
  mobileNumber: {
    type: String,
    required: [true, "Please enter your mobile number"],
    validate: {
      validator: function (v) {
        return /^[0-9]{10}$/.test(v);
      },
      message: "Please enter a valid 10-digit mobile number",
    },
  },
  hotelInfo: {
    name: {
      type: String,
      required: [true, "Please enter your hotel name"],
      maxlength: [100, "Hotel name cannot exceed 100 characters"],
      trim: true,
    },
    address: {
      street: {
        type: String,
        required: [true, "Please enter street address"],
        maxlength: [200, "Street address cannot exceed 200 characters"],
        trim: true,
      },
      city: {
        type: String,
        required: [true, "Please enter city"],
        maxlength: [50, "City name cannot exceed 50 characters"],
        trim: true,
      },
      state: {
        type: String,
        required: [true, "Please enter state"],
        maxlength: [50, "State name cannot exceed 50 characters"],
        trim: true,
      },
      country: {
        type: String,
        required: [true, "Please enter country"],
        maxlength: [50, "Country name cannot exceed 50 characters"],
        trim: true,
      },
      pincode: {
        type: String,
        required: [true, "Please enter pincode"],
        validate: {
          validator: function (v) {
            return /^[0-9]{4,10}$/.test(v);
          },
          message: "Please enter a valid pincode",
        },
      },
    },
  },
  role: {
    type: String,
    enum: ["user", "admin"],
    // Changed default to 'user' for better security
  },
  isEmailVerified: {
    type: Boolean,
    default: false,
  },
  settleAmount: {
    type: String,
    default: "7000",
  },
  accessPeriod: {
    startDate: {
      type: Date,
      default: Date.now,
    },
    endDate: {
      type: Date,
      default: () => new Date(Date.now() + 10 * 60 * 1000), // 10 minutes default
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  lastPasswordChange: {
    type: Date,
    default: Date.now,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Encrypt password before saving
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) {
    next();
  }

  try {
    this.password = await bcrypt.hash(this.password, 12);
    if (this.isModified("password")) {
      this.lastPasswordChange = Date.now();
    }
    next();
  } catch (error) {
    next(error);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Check if access period is valid
userSchema.methods.isAccessValid = function () {
  if (!this.accessPeriod.isActive) {
    return false;
  }

  const now = new Date();
  return now >= this.accessPeriod.startDate && now <= this.accessPeriod.endDate;
};

// Get remaining access time in minutes
userSchema.methods.getRemainingAccessTime = function () {
  const now = new Date();
  const end = new Date(this.accessPeriod.endDate);

  if (now > end || !this.accessPeriod.isActive) {
    return 0;
  }

  return Math.ceil((end - now) / (1000 * 60)); // Return minutes
};

// Get user profile without sensitive information
userSchema.methods.getPublicProfile = function () {
  const userObject = this.toObject();

  // Remove sensitive fields
  delete userObject.password;
  delete userObject.__v;

  return userObject;
};

// Static method to find users by hotel (for admin purposes)
userSchema.statics.findByHotel = function (hotelName) {
  return this.find({ "hotelInfo.name": new RegExp(hotelName, "i") });
};

// Virtual for full address
userSchema.virtual("hotelInfo.fullAddress").get(function () {
  const addr = this.hotelInfo.address;
  return `${addr.street}, ${addr.city}, ${addr.state}, ${addr.country} - ${addr.pincode}`;
});

// Ensure virtual fields are serialized
userSchema.set("toJSON", { virtuals: true });

module.exports = mongoose.model("User", userSchema);
