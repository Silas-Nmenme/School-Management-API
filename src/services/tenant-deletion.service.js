const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Tenant = require('../models/tenant.schema');
const Application = require('../models/application.schema');
const FileAsset = require('../models/file-asset.schema');
const Student = require('../models/student.schema');
const Staff = require('../models/staff.schema');
const Admin = require('../models/admin.schema');
const PasswordReset = require('../models/password-reset.schema');
const DeletionRequest = require('../models/deletion-request.schema');
const DeletionChallenge = require('../models/deletion-challenge.schema');
const { deleteObject } = require('./object-storage.service');
const { PlatformPayment, PlanTransfer, Announcement, AuditLog } = require('../models/platform.schema');

for (const file of fs.readdirSync(path.join(__dirname, '../models')).filter((name) => name.endsWith('.schema.js'))) {
  require(path.join(__dirname, '../models', file));
}

const preservedModels = new Set([
  'Tenant', 'DeletionRequest', 'DeletionChallenge', 'PlatformPayment', 'PlanTransfer', 'AuditLog', 'Announcement'
]);

const purgeTenant = async (requestId, reviewer) => {
  const existing = await DeletionRequest.findById(requestId);
  if (!existing) throw new Error('Deletion request not found');
  if (existing.status === 'completed') return existing;
  const now = new Date();
  const deletionRequest = await DeletionRequest.findOneAndUpdate({
    _id: requestId,
    $or: [
      { status: { $in: ['pending', 'purge_failed'] } },
      {
        status: 'purging',
        $or: [
          { purgeStartedAt: { $lt: new Date(now.getTime() - 30 * 60 * 1000) } },
          { purgeStartedAt: { $exists: false } }
        ]
      }
    ]
  }, {
    $set: {
      status: 'purging',
      purgeStartedAt: now,
      reviewedBy: reviewer._id,
      reviewerEmail: reviewer.email,
      reviewedAt: now
    }
  }, { new: true });
  if (!deletionRequest) throw new Error('This deletion request is already being processed');

  try {
    const tenantId = deletionRequest.tenant;
    const tenant = tenantId && await Tenant.findById(tenantId);
    if (tenant) {
      tenant.status = 'deactivated';
      await tenant.save();

      const [assets, applications, students, staff, admins] = await Promise.all([
        FileAsset.find({ tenant: tenant._id }).select('key provider resourceType mimeType').lean(),
        Application.find({ tenant: tenant._id }).select('documents').lean(),
        Student.find({ tenant: tenant._id }).select('_id').lean(),
        Staff.find({ tenant: tenant._id }).select('_id').lean(),
        Admin.find({ tenant: tenant._id }).select('_id').lean()
      ]);

      const objects = new Map();
      for (const asset of assets) {
        if (asset.key) {
          const resourceType = asset.resourceType || (asset.mimeType?.startsWith('image/') ? 'image' : 'raw');
          const object = { ...asset, resourceType };
          objects.set(`${object.provider}:${resourceType}:${object.key}`, object);
        }
      }
      for (const application of applications) {
        for (const document of application.documents || []) {
          if (document.key) {
            const provider = document.provider || 's3';
            const resourceType = document.resourceType || (document.mimeType?.startsWith('image/') ? 'image' : 'raw');
            objects.set(`${provider}:${resourceType}:${document.key}`, { ...document, provider, resourceType });
          }
        }
      }
      for (const object of objects.values()) await deleteObject(object);

      const accountKeys = [
        ...students.map(({ _id }) => `student:${_id}`),
        ...staff.map(({ _id }) => `staff:${_id}`),
        ...admins.map(({ _id }) => `admin:${_id}`)
      ];
      if (accountKeys.length) await PasswordReset.deleteMany({ account: { $in: accountKeys } });

      await Announcement.updateMany({ tenants: tenant._id }, { $pull: { tenants: tenant._id } });
      await PlanTransfer.deleteMany({ tenant: tenant._id, status: 'pending' });

      for (const payment of await PlatformPayment.find({ tenant: tenant._id })) {
        payment.tenant = null;
        payment.reference = `redacted-${payment._id}`;
        await payment.save();
      }
      for (const transfer of await PlanTransfer.find({ tenant: tenant._id })) {
        transfer.tenant = null;
        transfer.payerName = 'redacted';
        transfer.reference = `redacted-${transfer._id}`;
        transfer.rejectionReason = '';
        await transfer.save();
      }

      await AuditLog.deleteMany({ tenant: tenant._id });

      for (const Model of Object.values(mongoose.models)) {
        if (preservedModels.has(Model.modelName) || !Model.schema.path('tenant')) continue;
        await Model.deleteMany({ tenant: tenant._id });
      }

      await DeletionChallenge.deleteMany({
        $or: [{ tenant: tenant._id }, { deletionRequest: deletionRequest._id }]
      });
      await Tenant.deleteOne({ _id: tenant._id });
    }

    const auditSummary = `School data purge completed for request ${deletionRequest._id}`;
    if (reviewer?._id && !await AuditLog.exists({ action: 'school.deletion', summary: auditSummary })) {
      await AuditLog.create({
        actor: reviewer._id,
        actorEmail: 'redacted',
        action: 'school.deletion',
        summary: auditSummary
      });
    }

    deletionRequest.tenant = null;
    deletionRequest.schoolName = '';
    deletionRequest.requestedBy = null;
    deletionRequest.requesterEmail = 'redacted';
    deletionRequest.reason = '';
    deletionRequest.reviewReason = '';
    deletionRequest.reviewedBy = null;
    deletionRequest.reviewerEmail = 'redacted';
    deletionRequest.status = 'completed';
    deletionRequest.completedAt = new Date();
    await deletionRequest.save();
    return deletionRequest;
  } catch (error) {
    await DeletionRequest.updateOne({ _id: requestId, status: 'purging' }, { $set: { status: 'purge_failed' } });
    throw error;
  }
};

module.exports = { purgeTenant };
