const mongoose = require('mongoose');

const assignmentSubmissionSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  assignment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  text: { type: String, trim: true, default: null },
  fileKey: { type: String, trim: true, default: null },
  submittedAt: { type: Date, default: Date.now },
  score: { type: Number, min: 0, default: null },
  feedback: { type: String, trim: true, default: null },
  gradedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
  gradedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

assignmentSubmissionSchema.index(
  { tenant: 1, assignment: 1, student: 1 },
  { unique: true }
);

module.exports = mongoose.model('AssignmentSubmission', assignmentSubmissionSchema);
