const mongoose = require('mongoose');

const examAttemptSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  exam: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  startedAt: { type: Date, required: true },
  submittedAt: { type: Date, default: null },
  status: { type: String, enum: ['in_progress', 'submitted', 'timed_out', 'cancelled'], default: 'in_progress', index: true },
  answers: { type: mongoose.Schema.Types.Mixed, default: {} },
  // Marks given by a lecturer for written answers, by question ID
  textMarks: { type: mongoose.Schema.Types.Mixed, default: null },
  score: { type: Number, default: null },
  // Times the student switched away from the exam tab
  leftCount: { type: Number, default: 0 },
  integrityHash: { type: String, default: null }
}, { timestamps: true, versionKey: false });

examAttemptSchema.index({ tenant: 1, exam: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('ExamAttempt', examAttemptSchema);
