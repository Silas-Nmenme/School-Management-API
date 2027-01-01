const mongoose = require('mongoose');

const examSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  offering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
  title: { type: String, required: true, trim: true },
  instructions: { type: String, trim: true, default: null },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  durationMinutes: { type: Number, required: true, min: 1 },
  maxScore: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['draft', 'published', 'closed'], default: 'draft', index: true },
  // Never loaded unless asked for, so answers cannot leak through other endpoints
  questions: {
    type: [{
      type: { type: String, enum: ['choice', 'text'], required: true },
      prompt: { type: String, required: true },
      options: [String],
      correct: Number,
      marks: { type: Number, required: true }
    }],
    select: false
  },
  shuffle: { type: Boolean, default: false },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', required: true }
}, { timestamps: true, versionKey: false });

examSchema.index({ tenant: 1, offering: 1, title: 1 }, { unique: true });

module.exports = mongoose.model('Exam', examSchema);
