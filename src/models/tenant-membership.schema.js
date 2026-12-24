const mongoose = require('mongoose');

const tenantMembershipSchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'userModel'
  },
  userModel: {
    type: String,
    required: true,
    enum: ['Student', 'Staff', 'Admin']
  },
  role: {
    type: String,
    required: true,
    enum: ['school_admin', 'lecturer', 'finance', 'librarian', 'staff', 'student']
  },
  permissions: [{
    type: String,
    trim: true
  }],
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true,
  versionKey: false
});

tenantMembershipSchema.index({ tenant: 1, userModel: 1, user: 1 }, { unique: true });
tenantMembershipSchema.index({ tenant: 1, role: 1, isActive: 1 });

module.exports = mongoose.model('TenantMembership', tenantMembershipSchema);
