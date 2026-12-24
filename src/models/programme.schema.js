const mongoose = require('mongoose');

const programmeSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  faculty: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', required: true, index: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, trim: true, uppercase: true },
  level: {
    type: String,
    enum: ['diploma', 'undergraduate', 'postgraduate', 'masters', 'doctoral'],
    required: true
  },
  durationSemesters: { type: Number, required: true, min: 1 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true, versionKey: false });

programmeSchema.index({ tenant: 1, code: 1 }, { unique: true });
programmeSchema.index({ tenant: 1, department: 1, isActive: 1 });

module.exports = mongoose.model('Programme', programmeSchema);
