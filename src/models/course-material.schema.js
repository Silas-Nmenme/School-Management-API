const mongoose = require('mongoose');

const courseMaterialSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  offering: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: null },
  fileKey: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  sizeBytes: { type: Number, required: true, min: 0 },
  visibility: {
    type: String,
    enum: ['enrolled', 'public'],
    default: 'enrolled'
  },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', required: true }
}, { timestamps: true, versionKey: false });

courseMaterialSchema.index({ tenant: 1, offering: 1, createdAt: -1 });

module.exports = mongoose.model('CourseMaterial', courseMaterialSchema);
