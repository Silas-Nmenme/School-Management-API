// Platform-level records. Money here is paid by schools TO THE PLATFORM.
// School fees stay in Payment/Invoice and are never mixed with these.
const mongoose = require('mongoose');
const { Schema, model } = mongoose;
const tenantRef = { type: Schema.Types.ObjectId, ref: 'Tenant', index: true };
const opts = { timestamps: true, versionKey: false };

const plan = new Schema({
  key: { type: String, required: true, unique: true, enum: ['trial', 'basic', 'standard', 'premium', 'enterprise'] },
  priceMinor: { type: Number, required: true, min: 0 },
  currency: { type: String, default: 'NGN' },
  studentLimit: { type: Number, required: true, min: 0 },
  staffLimit: { type: Number, min: 0, default: 10 },
  courseLimit: { type: Number, min: 0, default: 50 },
  trialDays: { type: Number, default: 30, min: 0, max: 365 }
}, opts);

const platformPayment = new Schema({
  tenant: { ...tenantRef, required: true },
  plan: String,
  amountMinor: { type: Number, required: true, min: 1 },
  currency: { type: String, default: 'NGN' },
  method: { type: String, enum: ['bank_transfer', 'cash', 'pos', 'online'], required: true },
  reference: { type: String, required: true, unique: true, trim: true },
  months: { type: Number, required: true },
  periodStart: Date,
  periodEnd: Date,
  paidAt: { type: Date, default: Date.now, index: true }
}, opts);

const ticket = new Schema({
  tenant: { ...tenantRef, required: true },
  subject: { type: String, required: true, trim: true, maxlength: 150 },
  status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open', index: true },
  messages: [{ _id: false, from: { type: String, enum: ['school', 'platform'] }, name: String,
    body: { type: String, maxlength: 4000 }, at: { type: Date, default: Date.now } }]
}, opts);

const announcement = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 150 },
  body: { type: String, required: true, maxlength: 4000 },
  audience: { type: String, enum: ['all', 'selected'], required: true },
  tenants: [{ type: Schema.Types.ObjectId, ref: 'Tenant' }],
  email: { sent: { type: Number, default: 0 }, failed: { type: Number, default: 0 } }
}, opts);

const audit = new Schema({
  actor: { type: Schema.Types.ObjectId, ref: 'Admin', required: true },
  actorEmail: String,
  action: { type: String, required: true, index: true },
  tenant: tenantRef,
  summary: String,
  ip: String
}, opts);

const planTransfer = new Schema({
  tenant: { ...tenantRef, required: true },
  plan: { type: String, required: true },
  months: { type: Number, required: true },
  amountMinor: { type: Number, required: true },
  payerName: { type: String, required: true, maxlength: 100 },
  reference: { type: String, required: true, unique: true, maxlength: 100 },
  status: { type: String, enum: ['pending', 'confirmed', 'rejected'], default: 'pending' },
  rejectionReason: String
}, opts);
planTransfer.index({ tenant: 1, status: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

const platformSetting = new Schema({
  key: { type: String, unique: true, default: 'main' },
  bankAccount: { bankName: String, accountName: String, accountNumber: String }
}, opts);

module.exports = {
  PlanTransfer: model('PlanTransfer', planTransfer),
  PlatformSetting: model('PlatformSetting', platformSetting),
  Plan: model('Plan', plan),
  PlatformPayment: model('PlatformPayment', platformPayment),
  PlatformTicket: model('PlatformTicket', ticket),
  Announcement: model('Announcement', announcement),
  AuditLog: model('AuditLog', audit)
};
