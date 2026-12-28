const mongoose = require('mongoose');
const CourseMaterial = require('../models/course-material.schema');
const AssignmentSubmission = require('../models/assignment-submission.schema');
const FileAsset = require('../models/file-asset.schema');
const { createDownloadUrl } = require('../services/object-storage.service');
const { studentCourseMaterialFilter } = require('../services/course-material-access');
const { handle, fail } = require('./platform.controller');

const link = async (req, fileKey) => {
  const asset = fileKey && await FileAsset.findOne({ tenant: req.tenantId, key: fileKey, status: 'uploaded' });
  if (!asset) throw fail(404, 'The file was not found in storage');
  return createDownloadUrl({ key: asset.key, provider: asset.provider, resourceType: asset.resourceType, format: asset.format });
};
const id = (req) => (mongoose.isValidObjectId(req.params.id) ? req.params.id : null);

const material = handle(async (req) => {
  const own = req.auth.role === 'student' ? await studentCourseMaterialFilter(req) : {};
  const found = await CourseMaterial.findOne({ _id: id(req), tenant: req.tenantId, ...own });
  if (!found) throw fail(404, 'Material not found');
  return link(req, found.fileKey);
});

const submission = handle(async (req) => {
  const own = req.auth.role === 'student' ? { student: req.auth.id } : {};
  const found = await AssignmentSubmission.findOne({ _id: id(req), tenant: req.tenantId, ...own });
  if (!found) throw fail(404, 'Submission not found');
  return link(req, found.fileKey);
});

module.exports = { material, submission };
