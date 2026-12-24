const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  offering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  date: { type: Date, required: true },
  status: {
    type: String,
    enum: ['present', 'absent', 'late', 'excused'],
    required: true
  },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
  remarks: { type: String, trim: true, default: null }
}, { timestamps: true, versionKey: false });

attendanceSchema.index({ tenant: 1, offering: 1, student: 1, date: 1 }, { unique: true });
attendanceSchema.index({ tenant: 1, offering: 1, date: 1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
