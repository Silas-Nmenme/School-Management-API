const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null, index: true },
  provider: { type: String, enum: ['paystack', 'flutterwave', 'cash', 'bank_transfer', 'pos'], required: true },
  providerReference: { type: String, required: true, trim: true },
  currency: { type: String, required: true, uppercase: true },
  amountMinor: { type: Number, required: true, min: 1 },
  status: {
    type: String,
    enum: ['pending', 'processing', 'successful', 'failed', 'cancelled', 'refunded'],
    default: 'pending',
    index: true
  },
  providerResponse: { type: mongoose.Schema.Types.Mixed, default: null },
  paidAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

paymentSchema.index({ tenant: 1, provider: 1, providerReference: 1 }, { unique: true });

module.exports = mongoose.model('Payment', paymentSchema);
