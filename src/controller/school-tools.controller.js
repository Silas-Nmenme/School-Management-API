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
const IMPORT_REQUIRED = ['firstname', 'lastname', 'email', 'phone', 'age', 'level', 'department'];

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
  let cell = '', quoted = false, afterQuote = false;
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') { quoted = false; afterQuote = true; } else cell += c;
    } else if (afterQuote && c !== ',' && c !== '\n' && c !== '\r' && !/\s/.test(c)) {
      throw Object.assign(new Error('Unexpected character after a quoted CSV field'), { status: 400 });
    } else if (c === '"') {
      if (cell || afterQuote) throw Object.assign(new Error('Unexpected quote in an unquoted CSV field'), { status: 400 });
      quoted = true;
    }
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; afterQuote = false; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; afterQuote = false; rows.push([]); }
    else if (c !== '\r' && !afterQuote) cell += c;
  }
  if (quoted) throw Object.assign(new Error('The CSV contains an unclosed quoted field'), { status: 400 });
  rows.at(-1).push(cell);
  return rows.filter((row) => row.some((value) => value.trim()));
};

const importStudents = handle(async (req) => {
  const rows = parseCsv(String(req.body?.csv || '').replace(/^\uFEFF/, ''));
  if (rows.length < 2) throw fail(400, 'The file needs a heading row and at least one student');
  const headings = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ''));
  if (new Set(headings).size !== headings.length) throw fail(400, 'The CSV contains duplicate column headings');
  const missing = IMPORT_REQUIRED.filter((name) => !headings.includes(name));
  if (missing.length) throw fail(400, `Missing columns: ${missing.join(', ')}`);
  if (rows.length - 1 > ROW_LIMIT) throw fail(400, `Upload at most ${ROW_LIMIT} students at a time`);
  const departments = await Department.find({ tenant: req.tenantId, isActive: true }).populate('faculty', 'name');
  const departmentByName = new Map(departments.map((department) => [department.name.toLowerCase(), department]));
  const candidates = [], failed = [], seenEmails = new Set();
  for (let i = 1; i < rows.length; i += 1) {
    const rowNumber = i + 1;
    try {
      if (rows[i].length !== headings.length) throw new Error(`Expected ${headings.length} columns but found ${rows[i].length}`);
      const get = (name) => String(rows[i][headings.indexOf(name)] || '').trim();
      const empty = IMPORT_REQUIRED.filter((name) => !get(name));
      if (empty.length) throw new Error(`Missing ${empty.join(', ')}`);
      const email = get('email').toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email is not valid');
      if (seenEmails.has(email)) throw new Error('Email is duplicated in this file');
      seenEmails.add(email);
      const age = Number(get('age'));
      if (!Number.isInteger(age) || age < 1 || age > 120) throw new Error('Age must be a whole number from 1 to 120');
      const level = get('level').toUpperCase();
      if (!LEVELS.includes(level)) throw new Error(`Level must be one of ${LEVELS.join(', ')}`);
      const department = departmentByName.get(get('department').toLowerCase());
      if (!department) throw new Error('Department not found. Use the name exactly as listed.');
      if (!department.faculty) throw new Error(`${department.name} is not linked to a faculty. Fix it under Catalogues.`);
      candidates.push({ row: rowNumber, get, email, age, level, department });
    } catch (error) {
      failed.push({ row: rowNumber, reason: error.message });
    }
  }

  const candidateEmails = candidates.map((candidate) => candidate.email);
  const [existingApplications, existingStudents, currentStudents] = candidateEmails.length
    ? await Promise.all([
      Application.find({ tenant: req.tenantId, email: { $in: candidateEmails } }).distinct('email'),
      Student.find({ tenant: req.tenantId, email: { $in: candidateEmails } }).distinct('email'),
      Student.countDocuments({ tenant: req.tenantId })
    ])
    : [[], [], 0];
  const existingEmails = new Set([...existingApplications, ...existingStudents].map((email) => email.toLowerCase()));
  const limit = req.subscription?.limits?.students;
  let remainingSlots = limit == null ? Infinity : Math.max(0, limit - currentStudents);
  const ready = [];
  for (const candidate of candidates) {
    if (existingEmails.has(candidate.email)) {
      failed.push({ row: candidate.row, reason: 'An application or student account already exists for this email' });
    } else if (remainingSlots <= 0) {
      failed.push({ row: candidate.row, reason: `Your plan allows ${limit} students. Upgrade under Plan and billing to admit more.` });
    } else {
      ready.push(candidate);
      remainingSlots -= 1;
    }
  }

  if (req.body?.preview === true) {
    return {
      preview: true,
      valid: ready.map(({ row, email, department }) => ({ row, email, department: department.name })),
      failed: failed.sort((a, b) => a.row - b.row)
    };
  }

  const created = [];
  for (const candidate of ready) {
    let application;
    try {
      application = await Application.create({
        tenant: req.tenantId, studentId: await generateStudentId(req), firstName: candidate.get('firstname'), lastName: candidate.get('lastname'), email: candidate.email,
        phone: candidate.get('phone'), age: candidate.age, highSchool: 'Not provided (bulk upload)',
        departmentId: candidate.department._id, departmentName: candidate.department.name, facultyId: candidate.department.faculty._id, facultyName: candidate.department.faculty.name,
        course: candidate.get('course') || candidate.department.name
      });
      const result = await acceptApplicationAndProvisionStudent(req, application, { admissionLevel: candidate.level, remarks: 'Bulk upload' });
      created.push({ row: candidate.row, email: candidate.email, studentId: result.student.studentId, emailed: result.credentialsSent });
    } catch (error) {
      if (application && !application.studentAccount) await Application.deleteOne({ _id: application._id });
      failed.push({ row: candidate.row, reason: error.name === 'ValidationError' || error.statusCode || !error.code ? error.message : 'Could not save this student' });
    }
  }
  return { created, failed: failed.sort((a, b) => a.row - b.row) };
});

const exportStudents = async (req, res) => {
  try {
    const students = await Student.find({ tenant: req.tenantId })
      .select('studentId Firstname Lastname email phone age currentLevel')
      .sort({ studentId: 1 })
      .lean();
    const columns = ['studentId', 'firstName', 'lastName', 'email', 'phone', 'age', 'level'];
    const csvCell = (value) => {
      let cell = String(value ?? '');
      if (/^[\u0000-\u0020]*[=+\-@]/.test(cell)) cell = `'${cell}`;
      return `"${cell.replace(/"/g, '""')}"`;
    };
    const lines = [columns, ...students.map((student) => [
      student.studentId, student.Firstname, student.Lastname, student.email, student.phone, student.age, student.currentLevel
    ])].map((row) => row.map(csvCell).join(','));
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="students.csv"');
    res.status(200).send(`\uFEFF${lines.join('\r\n')}`);
  } catch (error) {
    console.error('Student export error:', error);
    res.status(500).json({ message: 'Unable to export student records' });
  }
};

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

module.exports = { bulkInvoice, importStudents, exportStudents, listNotifications, readNotifications, saveGateway, parseCsv };
