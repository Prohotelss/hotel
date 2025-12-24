const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  // Reference to booking
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true,
    index: true
  },
  
  // Reference to user (for data isolation)
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Payment Information
  amount: {
    type: Number,
    required: [true, 'Payment amount is required'],
    min: [0, 'Payment amount cannot be negative']
  },
  
  paymentType: {
    type: String,
    enum: ['advance', 'final', 'refund', 'additional'],
    default: 'advance',
    required: true
  },
  
  paymentMethod: {
    type: String,
    enum: ['cash', 'card', 'upi', 'bank_transfer', 'cheque'],
    required: [true, 'Payment method is required']
  },
  
  transactionId: {
    type: String,
    trim: true,
    sparse: true
  },
  
  paymentDate: {
    type: Date,
    default: Date.now
  },
  
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'completed'
  },
  
  notes: {
    type: String,
    maxlength: [500, 'Notes cannot exceed 500 characters'],
    trim: true
  },
  
  // For refunds, link to original payment
  refundOf: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Payment'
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

// ==================== VIRTUAL FIELDS ====================

paymentSchema.virtual('isAdvance').get(function() {
  return this.paymentType === 'advance';
});

paymentSchema.virtual('isFinal').get(function() {
  return this.paymentType === 'final';
});

paymentSchema.set('toJSON', { virtuals: true });
paymentSchema.set('toObject', { virtuals: true });

// ==================== INDEXES ====================

paymentSchema.index({ user: 1, booking: 1 });
paymentSchema.index({ user: 1, paymentDate: -1 });
paymentSchema.index({ user: 1, status: 1 });
paymentSchema.index({ user: 1, paymentMethod: 1 });
paymentSchema.index({ user: 1, paymentType: 1 });
paymentSchema.index({ user: 1, isActive: 1 });
paymentSchema.index({ transactionId: 1 }, { sparse: true });

// ==================== PRE-SAVE MIDDLEWARE ====================

paymentSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  
  // Auto-generate transaction ID if not provided
  if (!this.transactionId) {
    const timestamp = Date.now().toString().slice(-8);
    const random = Math.random().toString(36).substr(2, 6).toUpperCase();
    this.transactionId = `TXN${timestamp}${random}`;
  }
  
  next();
});

// ==================== INSTANCE METHODS ====================

paymentSchema.methods.isOwnedBy = function(userId) {
  return this.user && this.user.toString() === userId.toString();
};

paymentSchema.methods.safeUpdate = async function(userId, updateData) {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this payment.');
  }
  
  // Prevent updating critical fields
  const restrictedFields = ['_id', 'user', 'booking', 'transactionId', 'createdAt'];
  Object.keys(updateData).forEach(key => {
    if (!restrictedFields.includes(key)) {
      this[key] = updateData[key];
    }
  });
  
  return this.save();
};

paymentSchema.methods.markAsRefunded = async function(userId, refundAmount, notes = '') {
  if (!this.isOwnedBy(userId)) {
    throw new Error('Access denied. You do not own this payment.');
  }
  
  if (this.status === 'refunded') {
    throw new Error('Payment is already refunded');
  }
  
  if (refundAmount > this.amount) {
    throw new Error('Refund amount cannot exceed original payment amount');
  }
  
  this.status = 'refunded';
  await this.save();
  
  // Create refund payment record
  const Payment = mongoose.model('Payment');
  const refundPayment = new Payment({
    booking: this.booking,
    user: this.user,
    amount: refundAmount,
    paymentType: 'refund',
    paymentMethod: this.paymentMethod,
    notes: notes || `Refund for payment ${this.transactionId}`,
    refundOf: this._id
  });
  
  return refundPayment.save();
};

// ==================== STATIC METHODS ====================

paymentSchema.statics.forUser = function(userId, isAdmin = false) {
  const query = this.find();
  
  if (!isAdmin) {
    query.where('user').equals(userId);
  }
  
  query.where('isActive').equals(true);
  return query;
};

paymentSchema.statics.findByBooking = function(bookingId, userId, isAdmin = false) {
  const filter = { booking: bookingId, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ paymentDate: -1 });
};

paymentSchema.statics.findByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.find(filter).sort({ paymentDate: -1 });
};

paymentSchema.statics.findByIdAndUser = function(paymentId, userId, isAdmin = false) {
  const filter = { _id: paymentId, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.findOne(filter);
};

paymentSchema.statics.getPaymentSummary = async function(bookingId, userId, isAdmin = false) {
  const filter = { 
    booking: bookingId,
    status: 'completed',
    isActive: true 
  };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  const payments = await this.find(filter);
  
  return payments.reduce((summary, payment) => {
    if (payment.paymentType === 'refund') {
      summary.totalRefunded += payment.amount;
    } else {
      summary.totalPaid += payment.amount;
    }
    
    if (payment.paymentType === 'advance') {
      summary.advancePaid += payment.amount;
    }
    
    return summary;
  }, {
    totalPaid: 0,
    advancePaid: 0,
    totalRefunded: 0
  });
};

paymentSchema.statics.countByUser = function(userId, conditions = {}, isAdmin = false) {
  const filter = { ...conditions, isActive: true };
  
  if (!isAdmin) {
    filter.user = userId;
  }
  
  return this.countDocuments(filter);
};

// ==================== PRE-FIND MIDDLEWARE ====================

paymentSchema.pre(/^find/, function(next) {
  // Only add isActive filter if it's not explicitly set
  if (this.getFilter().isActive === undefined) {
    this.where('isActive').equals(true);
  }
  next();
});

paymentSchema.pre(/^find/, function(next) {
  // Don't populate if explicitly disabled
  if (this._mongooseOptions.populate === false) {
    return next();
  }
  
  // Check if populate has already been called
  if (this._mongooseOptions.populate && this._mongooseOptions.populate.length > 0) {
    return next();
  }
  
  // Populate with minimal fields
  this.populate({
    path: 'booking',
    select: 'bookingReference checkInDate checkOutDate totalAmount'
  });
  
  next();
});

module.exports = mongoose.model('Payment', paymentSchema);