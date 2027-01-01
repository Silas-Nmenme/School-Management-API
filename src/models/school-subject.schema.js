const mongoose = require('mongoose');

const schoolSubjectSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  code: { type: String, required: true, trim: true, uppercase: true },
  name: { type: String, required: true, trim: true },
  level: {
    type: String,
    enum: ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3']
  },
  framework: { type: String, required: true },
  sourceReference: { type: String, required: true },
  reviewStatus: { type: String, enum: ['needs_review', 'school_reviewed'], default: 'needs_review' },
  seeded: { type: Boolean, default: true },
  isActive: { type: Boolean, default: true }
}, { timestamps: true, versionKey: false });

schoolSubjectSchema.index({ tenant: 1, level: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('SchoolSubject', schoolSubjectSchema);
