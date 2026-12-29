const FileAsset = require('../models/file-asset.schema');
const CourseMaterial = require('../models/course-material.schema');
const { tenantFilter } = require('../middlewares/tenant');
const { studentCourseMaterialFilter } = require('../services/course-material-access');
const {
  createUploadUrl,
  confirmCloudinaryUpload,
  createDownloadUrl,
  deleteObject,
  getProvider
} = require('../services/object-storage.service');

const allowedPurposes = ['course-material', 'assignment-submission', 'profile', 'invoice', 'other'];
const allowedMimeTypes = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
];

const presignUpload = async (req, res) => {
  try {
    const { purpose, originalName, mimeType, sizeBytes } = req.body;
    if (!purpose || !allowedPurposes.includes(purpose)) {
      return res.status(400).json({ success: false, message: 'A valid file purpose is required' });
    }
    if (!originalName || !mimeType || !allowedMimeTypes.includes(mimeType)) {
      return res.status(400).json({ success: false, message: 'Original name and an allowed MIME type are required' });
    }
    if (!Number.isFinite(Number(sizeBytes)) || Number(sizeBytes) <= 0 || Number(sizeBytes) > 25 * 1024 * 1024) {
      return res.status(400).json({ success: false, message: 'File size must be between 1 byte and 25 MB' });
    }

    if (getProvider() === 'cloudinary' && Number(sizeBytes) > 10 * 1024 * 1024) {
      return res.status(400).json({ success: false, message: 'Files must be 10 MB or smaller on the current storage plan' });
    }

    const upload = await createUploadUrl({
      tenantId: req.tenantId,
      purpose,
      originalName,
      mimeType
    });

    const ownerModel = req.auth.role === 'student' ? 'Student' : req.auth.role === 'staff' || req.auth.role === 'teacher' ? 'Staff' : 'Admin';
    const asset = await FileAsset.create({
      tenant: req.tenantId,
      owner: req.auth.id,
      ownerModel,
      purpose,
      key: upload.key,
      provider: upload.provider,
      originalName,
      mimeType,
      sizeBytes: Number(sizeBytes),
      status: 'pending'
    });

    res.status(201).json({ success: true, assetId: asset._id, ...upload });
  } catch (error) {
    console.error('Presigned upload error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to prepare file upload' });
  }
};

const confirmUpload = async (req, res) => {
  try {
    const asset = await FileAsset.findOne(tenantFilter(req, { _id: req.params.assetId }));
    if (!asset) return res.status(404).json({ success: false, message: 'File asset not found' });
    if (asset.provider === 'cloudinary') {
      const { resourceType } = req.body || {};
      if (!['image', 'video', 'raw'].includes(resourceType)) {
        return res.status(400).json({ success: false, message: 'A valid Cloudinary resource type is required' });
      }
      const uploaded = await confirmCloudinaryUpload(asset.key, resourceType);
      asset.resourceType = uploaded.resourceType;
      asset.format = uploaded.format;
    }
    asset.status = 'uploaded';
    await asset.save();
    res.status(200).json({ success: true, asset });
  } catch (error) {
    console.error('File upload confirmation error:', error);
    res.status(500).json({ success: false, message: `Failed to confirm file upload: ${error.error?.message || error.message}` });
  }
};

const getDownloadUrl = async (req, res) => {
  try {
    const asset = await FileAsset.findOne(tenantFilter(req, { _id: req.params.assetId, status: 'uploaded' }));
    if (!asset) return res.status(404).json({ success: false, message: 'Uploaded file not found' });
    if (req.auth.role === 'student') {
      if (asset.purpose === 'course-material') {
        const material = await CourseMaterial.findOne(tenantFilter(req, {
          fileKey: asset.key,
          ...await studentCourseMaterialFilter(req)
        }));
        if (!material) return res.status(403).json({ success: false, message: 'You are not allowed to access this course material' });
      } else if (asset.ownerModel !== 'Student' || String(asset.owner) !== String(req.auth.id)) {
        return res.status(403).json({ success: false, message: 'You are not allowed to access this file' });
      }
    }
    const download = await createDownloadUrl({
      key: asset.key,
      provider: asset.provider,
      resourceType: asset.resourceType,
      format: asset.format
    });
    res.status(200).json({ success: true, ...download });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create download URL' });
  }
};

const deleteAsset = async (req, res) => {
  try {
    const asset = await FileAsset.findOne(tenantFilter(req, { _id: req.params.assetId }));
    if (!asset) return res.status(404).json({ success: false, message: 'File asset not found' });
    await deleteObject({
      key: asset.key,
      provider: asset.provider,
      resourceType: asset.resourceType
    });
    asset.status = 'deleted';
    await asset.save();
    res.status(200).json({ success: true, message: 'File deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete file' });
  }
};

module.exports = { presignUpload, confirmUpload, getDownloadUrl, deleteAsset };
