const mongoose = require('mongoose');

const courseOfferingSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  programme: { type: mongoose.Schema.Types.ObjectId, ref: 'Programme', required: true, index: true },
  academicSession: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', required: true, index: true },
  semester: { type: mongoose.Schema.Types.ObjectId, ref: 'Semester', required: true, index: true },
  lecturer: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
  capacity: { type: Number, required: true, min: 1 },
  status: {
    type: String,
    enum: ['draft', 'open', 'closed', 'cancelled'],
    default: 'draft',
    index: true
  }
}, { timestamps: true, versionKey: false });

courseOfferingSchema.index(
  { tenant: 1, course: 1, programme: 1, academicSession: 1, semester: 1 },
  { unique: true }
);

module.exports = mongoose.model('CourseOffering', courseOfferingSchema);
