const mongoose = require('mongoose');

const fileAssetSchema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  owner: { type: mongoose.Schema.Types.ObjectId, required: true, refPath: 'ownerModel' },
  ownerModel: { type: String, required: true, enum: ['Student', 'Staff', 'Admin'] },
  purpose: {
    type: String,
    required: true,
    enum: ['course-material', 'assignment-submission', 'profile', 'invoice', 'other']
  },
  key: { type: String, required: true, trim: true },
  provider: { type: String, enum: ['s3', 'cloudinary'], default: 's3' },
  resourceType: { type: String, enum: ['image', 'video', 'raw'], default: null },
  format: { type: String, default: null },
  originalName: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  sizeBytes: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['pending', 'uploaded', 'deleted'], default: 'pending' },
  expiresAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

fileAssetSchema.index({ tenant: 1, key: 1 }, { unique: true });
fileAssetSchema.index({ tenant: 1, ownerModel: 1, owner: 1, purpose: 1 });

module.exports = mongoose.model('FileAsset', fileAssetSchema);
