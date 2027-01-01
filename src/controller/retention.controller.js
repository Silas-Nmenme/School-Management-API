// Deletes the uploaded documents of rejected applicants once the school's retention period has passed.
const crypto = require('crypto');
const Tenant = require('../models/tenant.schema');
const Application = require('../models/application.schema');
const { deleteObject } = require('../services/object-storage.service');
const { handle, fail, whole } = require('./platform.controller');

const due = (tenantId, months) => {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  // Only rejected applications: admitted students' records are never touched
  return { tenant: tenantId, status: 'Rejected', updatedAt: { $lt: cutoff }, 'documents.0': { $exists: true } };
};

const purge = async (tenantId, months) => {
  let applications = 0, failed = 0;
  if (!months) return { applications, failed };
  for (const application of await Application.find(due(tenantId, months)).select('documents').limit(50).lean()) {
    try {
      for (const doc of application.documents) await deleteObject(doc);
      await Application.updateOne({ _id: application._id }, { $set: { documents: [] } });
      applications += 1;
    } catch (error) {
      console.error('Retention delete error:', error.message);
      failed += 1;
    }
  }
  return { applications, failed };
};

const preview = handle(async (req) => {
  const months = (await Tenant.findById(req.tenantId)).retentionMonths || 0;
  return { months, waiting: months ? await Application.countDocuments(due(req.tenantId, months)) : 0 };
});
const save = handle(async (req) => {
  const months = whole(req.body?.months, 0, 120, 'Months');
  await Tenant.updateOne({ _id: req.tenantId }, { retentionMonths: months });
  return { months };
});
const run = handle(async (req) => purge(req.tenantId, (await Tenant.findById(req.tenantId)).retentionMonths));

// For a daily scheduled call, protected by CRON_SECRET
const cron = handle(async (req) => {
  const expected = Buffer.from(`Bearer ${process.env.CRON_SECRET || ''}`);
  const given = Buffer.from(String(req.headers.authorization || ''));
  if (!process.env.CRON_SECRET || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) throw fail(401, 'Not allowed');
  let applications = 0, failed = 0;
  for (const school of await Tenant.find({ retentionMonths: { $gt: 0 } }).select('retentionMonths')) {
    const result = await purge(school._id, school.retentionMonths);
    applications += result.applications; failed += result.failed;
  }
  return { applications, failed };
});

module.exports = { preview, save, run, cron };
