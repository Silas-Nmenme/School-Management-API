const { AuditLog } = require('../models/platform.schema');
const { getEmailService } = require('../emails/service');
const { ENTITLEMENTS_VERSION, featuresForPlan, limitsForPlan } = require('./plan-entitlements');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const audit = (req, action, tenant, summary) => AuditLog.create({
  actor: req.superAdmin._id, actorEmail: req.superAdmin.email, action, tenant: tenant || undefined, summary, ip: req.ip
});

// Returns true only when the mail server accepted the message.
const notify = async (tenant, subject, text) => {
  try {
    const base = String(process.env.FRONTEND_URL || 'https://myedvora.vercel.app').split(',')[0].trim().replace(/\/$/, '');
    const url = `${base}/?school=${encodeURIComponent(tenant.slug)}#/login`;
    const result = await getEmailService().sendEmail(tenant.contactEmail, subject,
      `<p>${esc(text).replace(/\n/g, '<br>')}</p><p>Your school portal: <a href="${esc(url)}">${esc(url)}</a></p>`);
    return result?.success !== false;
  } catch (error) {
    console.error('School email error:', error.message);
    return false;
  }
};

const planAccess = (plan) => {
  const limits = limitsForPlan(plan);
  return {
    'limits.students': limits.students,
    'limits.staff': limits.staff,
    'limits.courses': limits.courses,
    features: featuresForPlan(plan.key),
    entitlementsVersion: ENTITLEMENTS_VERSION
  };
};

// Tells the platform owners by email that a school says it has paid
const notifyOwners = async (subject, message) => {
  try {
    const owners = await require('../models/admin.schema').find({ role: 'superadmin', tenant: null, isActive: { $ne: false } }).select('email');
    for (const owner of owners) await getEmailService().sendEmail(owner.email, subject, `<p>${esc(message)}</p>`);
  } catch (error) {
    console.error('Owner email error:', error.message);
  }
};

module.exports = { audit, notify, notifyOwners, planAccess, esc };
