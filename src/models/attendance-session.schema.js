const mongoose = require('mongoose');

// A class that is taking attendance. Students can only mark themselves while it is open.
const schema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  offering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
  opensAt: { type: Date, required: true },
  closesAt: { type: Date, required: true },
  code: { type: String, default: null }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('AttendanceSession', schema);
