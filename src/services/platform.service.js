const { AuditLog } = require('../models/platform.schema');
const { getEmailService } = require('../emails/service');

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

module.exports = { audit, notify, esc };
