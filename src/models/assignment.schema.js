const mongoose = require('mongoose');

const assignmentSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  offering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
  title: { type: String, required: true, trim: true },
  instructions: { type: String, required: true, trim: true },
  dueAt: { type: Date, required: true },
  maxScore: { type: Number, required: true, min: 0, default: 100 },
  status: {
    type: String,
    enum: ['draft', 'published', 'closed'],
    default: 'draft',
    index: true
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', required: true }
}, { timestamps: true, versionKey: false });

assignmentSchema.index({ tenant: 1, offering: 1, status: 1 });

module.exports = mongoose.model('Assignment', assignmentSchema);
