const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Admin = require('../models/admin.schema');
const Tenant = require('../models/tenant.schema');
const DeletionRequest = require('../models/deletion-request.schema');
const DeletionChallenge = require('../models/deletion-challenge.schema');
const { getEmailService } = require('../emails/service');
const { purgeTenant } = require('../services/tenant-deletion.service');

const fail = (status, message) => Object.assign(new Error(message), { status });
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
const digest = (value) => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET must be configured for deletion verification');
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update(value).digest('hex');
};
const safeEqual = (left, right) => {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const send = async (to, subject, content) => {
  const result = await getEmailService().sendEmail(to, subject, content);
  return result?.success !== false;
};
const respond = (fn) => async (req, res) => {
  try {
    const data = await fn(req);
    res.status(data.statusCode || 200).json({ success: true, ...data });
  } catch (error) {
    if (!error.status) console.error('School deletion error:', error);
    res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message
        : error.code === 11000 ? 'A deletion request for this school is already active'
          : 'The deletion operation could not be completed'
    });
  }
};
const passwordCheckedAdmin = async (req, { tenantId, role, allowDisabled = false }) => {
  const admin = await Admin.findOne({
    _id: req.auth.id,
    tenant: tenantId ?? null,
    role,
    ...(allowDisabled ? {} : { isActive: { $ne: false } })
  }).select('+password email name role tenant isActive');
  if (!admin || !await bcrypt.compare(String(req.body?.password || ''), admin.password)) {
    throw fail(403, 'The current administrator password is incorrect');
  }
  return admin;
};
const activeChallengeFilter = (purpose, actorId, tenantId, deletionRequestId) => ({
  purpose,
  actor: actorId,
  tenant: tenantId || null,
  deletionRequest: deletionRequestId || null,
  expiresAt: { $gt: new Date() },
  consumedAt: null,
  attempts: { $lt: 5 }
});
const verifyCode = async (filter, code) => {
  const challenge = await DeletionChallenge.findOne(filter);
  const provided = /^\d{6}$/.test(String(code || '')) ? digest(String(code)) : '';
  if (!challenge || !provided || !safeEqual(challenge.codeHash, provided)) {
    if (challenge) await DeletionChallenge.updateOne({ _id: challenge._id, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } });
    throw fail(400, 'The code is invalid or expired');
  }
  return challenge;
};
const createChallenge = async ({ purpose, tenantId, deletionRequestId, actor, recipient, subject, message }) => {
  if (!recipient) throw fail(409, 'The verified email address is not available');
  const scope = {
    purpose,
    actor: actor._id,
    tenant: tenantId || null,
    deletionRequest: deletionRequestId || null
  };
  await DeletionChallenge.deleteMany(scope);
  const code = String(crypto.randomInt(100000, 1000000));
  const challenge = await DeletionChallenge.create({
    ...scope,
    actorEmail: actor.email,
    codeHash: digest(code),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000)
  });
  try {
    const accepted = await send(recipient, subject,
      `<p>${escapeHtml(message)}</p><p>Your verification code is <strong>${code}</strong>. It expires in 10 minutes. Do not share it with anyone.</p>`);
    if (!accepted) throw new Error('Email service did not accept the message');
  } catch (error) {
    await DeletionChallenge.deleteOne({ _id: challenge._id });
    throw fail(502, 'Unable to send the verification code. No deletion request was made.');
  }
  return challenge;
};
const registeredIdentityMatches = (tenant, schoolName, registrationNumber) => {
  const registeredName = String(tenant.name || '').trim().toLocaleLowerCase();
  const suppliedName = String(schoolName || '').trim().toLocaleLowerCase();
  const registeredNumber = String(tenant.profile?.registrationNumber || '').trim().toUpperCase();
  const suppliedNumber = String(registrationNumber || '').trim().toUpperCase();
  return Boolean(registeredNumber && suppliedName && suppliedNumber
    && suppliedName === registeredName && suppliedNumber === registeredNumber);
};
const deletionLeaseExpiredAt = () => new Date(Date.now() - 30 * 60 * 1000);
const isStalePurge = (request) => request.status === 'purging'
  && (!request.purgeStartedAt || request.purgeStartedAt.getTime() < deletionLeaseExpiredAt().getTime());
const notificationForRequest = async (tenant, request) => {
  const admins = await Admin.find({ role: 'superadmin', tenant: null, isActive: { $ne: false } }).select('email');
  const outcomes = await Promise.all(admins.map((admin) => send(admin.email, 'School deletion request awaiting review',
    `<p>A deletion request for <strong>${escapeHtml(tenant.name)}</strong> is waiting for your review.</p><p>Reason: ${escapeHtml(request.reason)}</p><p>The school name and registration number were verified against the registration record.</p>`).catch(() => false)));
  return outcomes.some(Boolean);
};

const tenantRequestStatus = respond(async (req) => ({
  request: await DeletionRequest.findOne({ tenant: req.tenantId, status: { $in: ['pending', 'rejected', 'purging', 'purge_failed'] } })
    .sort({ createdAt: -1 }).select('status reason reviewReason createdAt reviewedAt')
}));

const tenantRequestOtp = respond(async (req) => {
  const tenant = await Tenant.findById(req.tenantId);
  if (!tenant || !tenant.contactEmail) throw fail(404, 'School registration contact email not found');
  if (await DeletionRequest.exists({ tenant: tenant._id, status: { $in: ['pending', 'purging', 'purge_failed'] } })) {
    throw fail(409, 'A deletion request is already awaiting review or processing');
  }
  const admin = await passwordCheckedAdmin(req, { tenantId: tenant._id, role: 'admin' });
  await createChallenge({
    purpose: 'tenant_request',
    tenantId: tenant._id,
    actor: admin,
    recipient: tenant.contactEmail,
    subject: 'Verify your school deletion request',
    message: `A school deletion request was started by ${admin.name} for ${tenant.name}.`
  });
  return { message: `A verification code was sent to ${tenant.contactEmail.replace(/(^.).*(@.*$)/, '$1***$2')}` };
});

const tenantVerifyOtp = respond(async (req) => {
  const challenge = await verifyCode(activeChallengeFilter('tenant_request', req.auth.id, req.tenantId), req.body?.code);
  const token = crypto.randomBytes(32).toString('hex');
  challenge.verifiedAt = new Date();
  challenge.tokenHash = digest(token);
  await challenge.save();
  return { challengeToken: token };
});

const tenantSubmitRequest = respond(async (req) => {
  const tenant = await Tenant.findById(req.tenantId);
  if (!tenant) throw fail(404, 'School not found');
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 30 || reason.length > 2000) throw fail(400, 'Explain the reason in 30 to 2000 characters');
  if (!registeredIdentityMatches(tenant, req.body?.schoolName, req.body?.registrationNumber)) {
    throw fail(400, 'The school name or registration number does not match the registration record');
  }
  const challenge = await DeletionChallenge.findOne({
    ...activeChallengeFilter('tenant_request', req.auth.id, tenant._id),
    verifiedAt: { $gt: new Date(Date.now() - 15 * 60 * 1000) },
    tokenHash: digest(String(req.body?.challengeToken || ''))
  });
  if (!challenge) throw fail(403, 'Verify the email code before submitting this request');
  if (await DeletionRequest.exists({ tenant: tenant._id, status: { $in: ['pending', 'purging', 'purge_failed'] } })) {
    throw fail(409, 'A deletion request is already awaiting review or processing');
  }

  const request = await DeletionRequest.create({
    tenant: tenant._id,
    schoolName: tenant.name,
    requestedBy: req.auth.id,
    requesterEmail: req.auth.email,
    requesterRole: 'school_admin',
    reason,
    identityVerifiedAt: new Date(),
    status: 'pending'
  });
  challenge.consumedAt = new Date();
  await challenge.save();
  const emailSent = await notificationForRequest(tenant, request);
  return { statusCode: 201, request, emailSent };
});

const listDeletionRequests = respond(async (req) => {
  const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
  const filter = {
    $or: [
      { status: { $in: ['pending', 'purge_failed'] } },
      { status: 'purging', $or: [{ purgeStartedAt: { $lt: deletionLeaseExpiredAt() } }, { purgeStartedAt: { $exists: false } }] }
    ]
  };
  const [items, total] = await Promise.all([
    DeletionRequest.find(filter).populate('tenant', 'name slug contactEmail profile').populate('requestedBy', 'name email')
      .sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).lean(),
    DeletionRequest.countDocuments(filter)
  ]);
  return { items, page, total, pages: Math.ceil(total / 20) };
});

const platformDeleteOtp = respond(async (req) => {
  if (!mongoose.isValidObjectId(req.params.tenantId)) throw fail(400, 'Invalid school ID');
  const tenant = await Tenant.findById(req.params.tenantId);
  if (!tenant) throw fail(404, 'School not found');
  const admin = await passwordCheckedAdmin(req, { role: 'superadmin' });
  await createChallenge({
    purpose: 'platform_delete',
    tenantId: tenant._id,
    actor: admin,
    recipient: admin.email,
    subject: 'Confirm school deletion',
    message: `A permanent deletion was requested for ${tenant.name}.`
  });
  return { message: `A verification code was sent to ${admin.email.replace(/(^.).*(@.*$)/, '$1***$2')}` };
});

const deleteSchoolDirectly = respond(async (req) => {
  if (!mongoose.isValidObjectId(req.params.tenantId)) throw fail(400, 'Invalid school ID');
  const tenant = await Tenant.findById(req.params.tenantId);
  if (!tenant) throw fail(404, 'School not found');
  if (String(req.body?.schoolName || '').trim().toLocaleLowerCase() !== tenant.name.trim().toLocaleLowerCase()) {
    throw fail(400, 'Type the exact school name to confirm deletion');
  }
  if (await DeletionRequest.exists({ tenant: tenant._id, status: { $in: ['pending', 'purging', 'purge_failed'] } })) {
    throw fail(409, 'A deletion request is already awaiting review or processing');
  }
  const admin = await Admin.findOne({ _id: req.auth.id, role: 'superadmin', tenant: null, isActive: { $ne: false } }).select('email');
  const challenge = await verifyCode(activeChallengeFilter('platform_delete', req.auth.id, tenant._id), req.body?.code);
  challenge.consumedAt = new Date();
  await challenge.save();
  const request = await DeletionRequest.create({
    tenant: tenant._id,
    schoolName: tenant.name,
    requestedBy: admin._id,
    requesterEmail: admin.email,
    requesterRole: 'superadmin',
    reason: 'Direct deletion requested by the platform administrator',
    identityVerifiedAt: new Date(),
    status: 'pending'
  });
  const completed = await purgeTenant(request._id, admin);
  return { request: completed, message: 'School data has been deleted from the platform' };
});

const requestApprovalOtp = respond(async (req) => {
  if (!mongoose.isValidObjectId(req.params.requestId)) throw fail(400, 'Invalid deletion request ID');
  const request = await DeletionRequest.findById(req.params.requestId).populate('tenant', 'name');
  if (!request?.tenant || (!['pending', 'purge_failed'].includes(request.status) && !isStalePurge(request))) {
    throw fail(404, 'Deletion request is not available for approval');
  }
  const admin = await passwordCheckedAdmin(req, { role: 'superadmin' });
  await createChallenge({
    purpose: 'deletion_approval',
    tenantId: request.tenant._id,
    deletionRequestId: request._id,
    actor: admin,
    recipient: admin.email,
    subject: 'Approve school deletion request',
    message: `A permanent deletion approval was requested for ${request.tenant.name}.`
  });
  return { message: `A verification code was sent to ${admin.email.replace(/(^.).*(@.*$)/, '$1***$2')}` };
});

const approveDeletionRequest = respond(async (req) => {
  if (!mongoose.isValidObjectId(req.params.requestId)) throw fail(400, 'Invalid deletion request ID');
  const request = await DeletionRequest.findById(req.params.requestId).populate('tenant', 'name');
  if (!request?.tenant || (!['pending', 'purge_failed'].includes(request.status) && !isStalePurge(request))) {
    throw fail(404, 'Deletion request is not available for approval');
  }
  if (String(req.body?.schoolName || '').trim().toLocaleLowerCase() !== request.tenant.name.trim().toLocaleLowerCase()) {
    throw fail(400, 'Type the exact school name to confirm deletion');
  }
  const tenant = await Tenant.findById(request.tenant._id).select('profile.registrationNumber');
  const registrationNumber = String(req.body?.registrationNumber || '').trim().toUpperCase();
  if (!tenant?.profile?.registrationNumber || registrationNumber !== tenant.profile.registrationNumber.trim().toUpperCase()) {
    throw fail(400, 'The school registration number does not match the registration record');
  }
  const admin = await Admin.findOne({ _id: req.auth.id, role: 'superadmin', tenant: null, isActive: { $ne: false } }).select('email');
  const challenge = await verifyCode(activeChallengeFilter('deletion_approval', req.auth.id, request.tenant._id, request._id), req.body?.code);
  challenge.consumedAt = new Date();
  await challenge.save();
  const completed = await purgeTenant(request._id, admin);
  return { request: completed, message: 'The approved school data has been deleted from the platform' };
});

const rejectDeletionRequest = respond(async (req) => {
  if (!mongoose.isValidObjectId(req.params.requestId)) throw fail(400, 'Invalid deletion request ID');
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 10 || reason.length > 500) throw fail(400, 'Provide a rejection reason of 10 to 500 characters');
  const request = await DeletionRequest.findOneAndUpdate(
    { _id: req.params.requestId, status: 'pending' },
    { status: 'rejected', reviewedBy: req.superAdmin._id, reviewerEmail: req.superAdmin.email, reviewReason: reason, reviewedAt: new Date() },
    { new: true }
  ).populate('tenant', 'name');
  if (!request) throw fail(409, 'This deletion request is no longer pending');
  let emailSent = false;
  if (request.requesterEmail) {
    emailSent = await send(request.requesterEmail, 'School deletion request not approved',
      `<p>The request for ${escapeHtml(request.schoolName)} was not approved.</p><p>Reason: ${escapeHtml(reason)}</p>`).catch(() => false);
  }
  return { request, emailSent };
});

module.exports = {
  tenantRequestStatus,
  tenantRequestOtp,
  tenantVerifyOtp,
  tenantSubmitRequest,
  listDeletionRequests,
  platformDeleteOtp,
  deleteSchoolDirectly,
  requestApprovalOtp,
  approveDeletionRequest,
  rejectDeletionRequest
};
