const mongoose = require('mongoose');

const deletionRequestSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', default: null },
  schoolName: { type: String, default: '' },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
  requesterEmail: { type: String, default: '' },
  requesterRole: { type: String, enum: ['school_admin', 'superadmin'], required: true },
  reason: { type: String, default: '', maxlength: 2000 },
  identityVerifiedAt: Date,
  status: { type: String, enum: ['pending', 'rejected', 'purging', 'purge_failed', 'completed'], default: 'pending', index: true },
  purgeStartedAt: Date,
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
  reviewerEmail: { type: String, default: '' },
  reviewReason: { type: String, default: '', maxlength: 500 },
  reviewedAt: Date,
  completedAt: Date
}, { timestamps: true, versionKey: false });

deletionRequestSchema.index({ tenant: 1, status: 1 });
deletionRequestSchema.index(
  { tenant: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['pending', 'purging', 'purge_failed'] } } }
);

module.exports = mongoose.model('DeletionRequest', deletionRequestSchema);
