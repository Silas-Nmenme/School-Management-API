const mongoose = require('mongoose');

const semesterSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  academicSession: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, trim: true, uppercase: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  status: {
    type: String,
    enum: ['draft', 'upcoming', 'active', 'closed'],
    default: 'draft',
    index: true
  }
}, { timestamps: true, versionKey: false });

semesterSchema.index({ tenant: 1, academicSession: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('Semester', semesterSchema);
