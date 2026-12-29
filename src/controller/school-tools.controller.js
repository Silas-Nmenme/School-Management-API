const crypto = require('crypto');
const mongoose = require('mongoose');
const Student = require('../models/student.schema');
const Invoice = require('../models/invoice.schema');
const Application = require('../models/application.schema');
const Department = require('../models/department.schema');
const Tenant = require('../models/tenant.schema');
const Notification = require('../models/notification.schema');
const { handle, fail, text, school } = require('./platform.controller');
const { audit } = require('../services/platform.service');
const { notifyStudents } = require('../services/notify-students');
const { generateStudentId } = require('../services/student-id');
const { acceptApplicationAndProvisionStudent } = require('../services/admission-student-account');

const LEVELS = ['100L', '200L', '300L', '400L', '500L', '600L'];
const ROW_LIMIT = 50;

// ---- Bill a level or department at once ----
const bulkInvoice = handle(async (req) => {
  const b = req.body || {};
  const description = text(b.description, 200, 'Description');
  const amountMinor = Math.round(Number(b.amount) * 100);
  if (!Number.isInteger(amountMinor) || amountMinor < 1) throw fail(400, 'Amount must be above zero');
  const dueAt = b.dueAt ? new Date(b.dueAt) : null;
  if (dueAt && Number.isNaN(dueAt.getTime())) throw fail(400, 'Enter a valid due date');
  const filter = { tenant: req.tenantId, isActive: { $ne: false } };
  if (b.level) {
    if (!LEVELS.includes(b.level)) throw fail(400, 'Choose a valid level');
    filter.currentLevel = b.level;
  }
  if (b.department) {
    if (!mongoose.isValidObjectId(b.department)) throw fail(400, 'Choose a valid department');
    filter.email = { $in: await Application.distinct('email', { tenant: req.tenantId, departmentId: b.department, status: 'Accepted' }) };
  }
  const matched = await Student.find(filter).distinct('_id');
  const billed = new Set((await Invoice.find({ tenant: req.tenantId, description, student: { $in: matched }, status: { $ne: 'cancelled' } }).distinct('student')).map(String));
  const students = matched.filter((id) => !billed.has(String(id)));
  const summary = { matched: matched.length, alreadyBilled: billed.size, toBill: students.length, totalMinor: students.length * amountMinor };
  if (b.preview !== false) return { ...summary, preview: true };
  if (!students.length) throw fail(409, 'No students to bill. They may already have this invoice.');
  await Invoice.insertMany(students.map((student) => ({
    tenant: req.tenantId, student, invoiceNumber: `${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    description, currency: 'NGN', amountMinor, status: 'issued', issuedAt: new Date(), dueAt
  })));
  await notifyStudents(req.tenantId, students, 'New invoice', `${description} has been added to your account.`);
  return { ...summary, preview: false };
});

// ---- Add many students from a spreadsheet saved as CSV ----
const parseCsv = (source) => {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); } else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter((row) => row.some((value) => value.trim()));
};

const importStudents = handle(async (req) => {
  const rows = parseCsv(String(req.body?.csv || '').replace(/^\uFEFF/, ''));
  if (rows.length < 2) throw fail(400, 'The file needs a heading row and at least one student');
  const headings = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ''));
  const required = ['firstname', 'lastname', 'email', 'phone', 'age', 'level', 'department'];
  const missing = required.filter((name) => !headings.includes(name));
  if (missing.length) throw fail(400, `Missing columns: ${missing.join(', ')}`);
  if (rows.length - 1 > ROW_LIMIT) throw fail(400, `Upload at most ${ROW_LIMIT} students at a time`);
  const departments = await Department.find({ tenant: req.tenantId, isActive: true }).populate('faculty', 'name');
  const created = [], failed = [];
  for (let i = 1; i < rows.length; i += 1) {
    const get = (name) => String(rows[i][headings.indexOf(name)] || '').trim();
    let application;
    try {
      const empty = required.filter((name) => !get(name));
      if (empty.length) throw new Error(`Missing ${empty.join(', ')}`);
      const email = get('email').toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email is not valid');
      const department = departments.find((d) => d.name.toLowerCase() === get('department').toLowerCase());
      if (!department) throw new Error('Department not found. Use the name exactly as listed.');
      if (!department.faculty) throw new Error(`${department.name} is not linked to a faculty. Fix it under Catalogues.`);
      if (await Application.exists({ tenant: req.tenantId, email })) throw new Error('An application already exists for this email');
      application = await Application.create({
        tenant: req.tenantId, studentId: await generateStudentId(req), firstName: get('firstname'), lastName: get('lastname'), email,
        phone: get('phone'), age: Number(get('age')), highSchool: 'Not provided (bulk upload)',
        departmentId: department._id, departmentName: department.name, facultyId: department.faculty._id, facultyName: department.faculty.name,
        course: get('course') || department.name
      });
      const result = await acceptApplicationAndProvisionStudent(req, application, { admissionLevel: get('level').toUpperCase(), remarks: 'Bulk upload' });
      created.push({ row: i + 1, email, studentId: result.student.studentId, emailed: result.credentialsSent });
    } catch (error) {
      // Leave nothing half made, so the row can be fixed and uploaded again
      if (application && !application.studentAccount) await Application.deleteOne({ _id: application._id });
      failed.push({ row: i + 1, reason: error.name === 'ValidationError' || error.statusCode || !error.code ? error.message : 'Could not save this student' });
    }
  }
  return { created, failed };
});

// ---- Student notifications ----
const listNotifications = handle(async (req) => {
  const mine = { tenant: req.tenantId, student: req.auth.id };
  const [items, unread] = await Promise.all([Notification.find(mine).sort({ createdAt: -1 }).limit(15).lean(), Notification.countDocuments({ ...mine, readAt: null })]);
  return { items, unread };
});
const readNotifications = handle(async (req) => {
  await Notification.updateMany({ tenant: req.tenantId, student: req.auth.id, readAt: null }, { readAt: new Date() });
  return {};
});

// ---- Super admin: the school's payment subaccounts ----
const saveGateway = handle(async (req) => {
  const tenant = await school(req.params.tenantId);
  const clean = (value, label) => {
    const out = text(value, 100, label, false);
    if (out && !/^[A-Za-z0-9_-]+$/.test(out)) throw fail(400, `${label} has characters that are not allowed`);
    return out;
  };
  const gateway = { paystackSubaccount: clean(req.body?.paystackSubaccount, 'Paystack code'), flutterwaveSubaccount: clean(req.body?.flutterwaveSubaccount, 'Flutterwave ID') };
  await Tenant.updateOne({ _id: tenant._id }, { gateway });
  await audit(req, 'school.gateway', tenant._id, `${tenant.name}: payment codes updated`);
  return { gateway };
});

module.exports = { bulkInvoice, importStudents, listNotifications, readNotifications, saveGateway, parseCsv };
