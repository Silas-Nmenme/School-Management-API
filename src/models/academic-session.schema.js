const mongoose = require('mongoose');

const academicSessionSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, trim: true, uppercase: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  status: {
    type: String,
    enum: ['draft', 'upcoming', 'active', 'closed'],
    default: 'draft',
    index: true
  },
  isActive: { type: Boolean, default: false }
}, { timestamps: true, versionKey: false });

academicSessionSchema.index({ tenant: 1, code: 1 }, { unique: true });
academicSessionSchema.index({ tenant: 1, status: 1 });

module.exports = mongoose.model('AcademicSession', academicSessionSchema);
