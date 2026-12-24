const mongoose = require('mongoose');

const courseRegistrationSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  offering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
  academicSession: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', required: true },
  semester: { type: mongoose.Schema.Types.ObjectId, ref: 'Semester', required: true },
  status: {
    type: String,
    enum: ['pending', 'registered', 'dropped', 'completed', 'rejected'],
    default: 'pending',
    index: true
  },
  units: { type: Number, required: true, min: 0 },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
  approvedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

courseRegistrationSchema.index(
  { tenant: 1, student: 1, offering: 1 },
  { unique: true }
);
courseRegistrationSchema.index({ tenant: 1, academicSession: 1, semester: 1, status: 1 });

module.exports = mongoose.model('CourseRegistration', courseRegistrationSchema);
