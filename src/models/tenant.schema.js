const mongoose = require('mongoose');

const tenantSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  slug: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    index: true
  },
  logoUrl: {
    type: String,
    trim: true,
    default: null
  },
  address: {
    street: String,
    city: String,
    state: String,
    country: String,
    postalCode: String
  },
  contactEmail: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },
  profile: {
    schoolType: { type: String, enum: ['Primary school', 'Secondary school', 'University', 'Nursery/Primary', 'Secondary', 'Primary and Secondary', 'Polytechnic', 'College', 'Training centre'] },
    ownership: { type: String, enum: ['Private', 'Public', 'Faith-based'] },
    yearEstablished: { type: Number, min: 1800, max: 2100 },
    registrationNumber: { type: String, trim: true },
    studentPopulation: { type: String, enum: ['1-100', '101-500', '501-2000', 'Over 2000'] },
    website: { type: String, trim: true },
    motto: { type: String, trim: true },
    contactPersonName: { type: String, trim: true },
    contactPersonRole: { type: String, trim: true }
  },
  contactPhone: {
    type: String,
    trim: true
  },
  status: {
    type: String,
    enum: ['pending', 'active', 'suspended', 'deactivated', 'rejected'],
    default: 'pending',
    index: true
  },
  // Shown to students on their invoices. Never returned by the public school lookup.
  bankAccount: { bankName: String, accountName: String, accountNumber: String },
  // The school's own subaccount with each payment provider, so online fees settle to the school
  gateway: { paystackSubaccount: String, flutterwaveSubaccount: String },
  // Delete rejected applicants' documents after this many months; 0 keeps them
  retentionMonths: { type: Number, default: 0 },
  statusReason: { type: String, trim: true, default: '' },
  customDomains: [{
    type: String,
    lowercase: true,
    trim: true
  }],
  settings: {
    primaryColor: { type: String, default: '#667eea' },
    secondaryColor: { type: String, default: '#764ba2' },
    allowStudentRegistration: { type: Boolean, default: true }
  }
}, {
  timestamps: true,
  versionKey: false
});

tenantSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Tenant', tenantSchema);
