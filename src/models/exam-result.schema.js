const mongoose = require('mongoose');

const examResultSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  exam: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true, index: true },
  attempt: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamAttempt', default: null, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  score: { type: Number, min: 0, required: true },
  approvalStatus: { type: String, enum: ['draft', 'pending', 'approved'], default: 'pending', index: true },
  published: { type: Boolean, default: false, index: true },
  publishedAt: { type: Date, default: null },
  gradedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  approvedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

examResultSchema.index({ tenant: 1, exam: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('ExamResult', examResultSchema);
