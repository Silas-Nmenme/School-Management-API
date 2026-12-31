const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null, index: true },
  installments: [{ _id: false, dueAt: Date, amountMinor: Number }],
  remindedAt: { type: Date, default: null },
  invoiceNumber: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  currency: { type: String, required: true, uppercase: true, default: 'NGN' },
  amountMinor: { type: Number, required: true, min: 1 },
  status: {
    type: String,
    enum: ['draft', 'issued', 'partially_paid', 'paid', 'cancelled', 'overdue'],
    default: 'draft',
    index: true
  },
  dueAt: { type: Date, default: null },
  issuedAt: { type: Date, default: null },
  paidAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

invoiceSchema.index({ tenant: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ tenant: 1, student: 1, status: 1 });

module.exports = mongoose.model('Invoice', invoiceSchema);
