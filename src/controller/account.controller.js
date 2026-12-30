// Password reset for every kind of account, and the school logo.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Student = require('../models/student.schema');
const Staff = require('../models/staff.schema');
const Admin = require('../models/admin.schema');
const Tenant = require('../models/tenant.schema');
const PasswordReset = require('../models/password-reset.schema');
const { getEmailService } = require('../emails/service');
const { handle, fail, text } = require('./platform.controller');

const find = async (req, type, email) => {
  if (type === 'owner') return Admin.findOne({ email, role: 'superadmin', tenant: null });
  const model = { student: Student, staff: Staff, admin: Admin }[type];
  if (!model) throw fail(400, 'Choose an account type');
  if (!req.tenantId) throw fail(400, 'Open your school portal link first, then reset your password');
  return model.findOne({ tenant: req.tenantId, email });
};
const inputs = (req) => ({ type: String(req.body?.accountType || ''), email: text(req.body?.email, 200, 'Email').toLowerCase() });
const hash = (code) => crypto.createHmac('sha256', String(process.env.JWT_SECRET)).update(code).digest('hex');

// The answer is the same whether or not the account exists
const requestCode = handle(async (req) => {
  const { type, email } = inputs(req);
  const user = await find(req, type, email);
  if (user && user.isActive !== false) {
    const code = String(crypto.randomInt(1000000)).padStart(6, '0');
    await PasswordReset.findOneAndUpdate({ account: `${type}:${user._id}` }, { codeHash: hash(code), attempts: 0, expiresAt: new Date(Date.now() + 10 * 60000) }, { upsert: true });
    try {
      await getEmailService().sendEmail(email, 'Your password reset code', `<p>Your code is <strong>${code}</strong>. It works for 10 minutes.</p><p>If you did not ask for this, ignore this email.</p>`);
    } catch (error) {
      console.error('Reset email error:', error.message);
    }
  }
  return { message: 'If that account exists, a code has been emailed to it' };
});

const resetPassword = handle(async (req) => {
  const { type, email } = inputs(req);
  const code = String(req.body?.code || '').trim();
  const password = String(req.body?.newPassword || '');
  if (password.length < 8 || password.length > 72) throw fail(400, 'Use a password of 8 to 72 characters');
  const user = await find(req, type, email);
  const wrong = fail(400, 'That code is wrong or has expired. Ask for a new one.');
  if (!user) throw wrong;
  // Count the attempt first, so parallel guesses cannot get past the limit
  const record = await PasswordReset.findOneAndUpdate({ account: `${type}:${user._id}`, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } }, { new: true });
  if (!record || record.codeHash !== hash(code)) throw wrong;
  if (!(await PasswordReset.deleteOne({ _id: record._id })).deletedCount) throw wrong;
  const update = { password: await bcrypt.hash(password, 10) };
  if (user.schema.path('mustChangePassword')) update.mustChangePassword = false;
  await user.constructor.updateOne({ _id: user._id }, update);
  return { message: 'Password changed. You can sign in now.' };
});

// The browser shrinks the picture first, so it can be kept with the school record
const saveLogo = handle(async (req) => {
  const logo = String(req.body?.logo || '');
  if (logo && (logo.length > 150000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(logo))) throw fail(400, 'Choose a PNG, JPG or WebP picture');
  await Tenant.updateOne({ _id: req.tenantId }, { logoUrl: logo || null });
  return { logoUrl: logo || null };
});

module.exports = { requestCode, resetPassword, saveLogo };
