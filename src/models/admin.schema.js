const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  role: {
    type: String,
    required: true,
    enum: ['superadmin', 'admin', 'moderator']
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  versionKey: false
});

adminSchema.index({ tenant: 1, email: 1 }, { unique: true, sparse: true });
adminSchema.plugin(require('./account-security'));
const Admin = mongoose.model('Admin', adminSchema);
module.exports = Admin;
