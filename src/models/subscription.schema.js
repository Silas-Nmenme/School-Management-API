const mongoose = require('mongoose');

const subscriptionSchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    unique: true,
    index: true
  },
  plan: {
    type: String,
    enum: ['trial', 'basic', 'standard', 'premium', 'enterprise'],
    default: 'trial'
  },
  status: {
    type: String,
    enum: ['trial', 'active', 'past_due', 'cancelled', 'expired'],
    default: 'trial',
    index: true
  },
  trialEndsAt: Date,
  currentPeriodEndsAt: Date,
  limits: {
    students: { type: Number, default: 100 },
    staff: { type: Number, default: 10 },
    storageMb: { type: Number, default: 500 },
    courses: { type: Number, default: 50 }
  },
  features: [{
    type: String,
    trim: true
  }],
  entitlementsVersion: { type: Number, default: 0 },
  providerCustomerId: String,
  providerSubscriptionId: String
}, {
  timestamps: true,
  versionKey: false
});

module.exports = mongoose.model('Subscription', subscriptionSchema);
