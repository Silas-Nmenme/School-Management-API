// Class score sheets, the course registration slip and exam card, and unpaid fees.
const mongoose = require('mongoose');
const Exam = require('../models/exam.schema');
const ExamResult = require('../models/exam-result.schema');
const CourseOffering = require('../models/course-offering.schema');
const CourseRegistration = require('../models/course-registration.schema');
const Student = require('../models/student.schema');
const Invoice = require('../models/invoice.schema');
const Payment = require('../models/payment.schema');
require('../models/course.schema');
require('../models/academic-session.schema');
require('../models/semester.schema');
const { handle, fail } = require('./platform.controller');
const { emailStudent, money } = require('../services/student-mail');
const { overdueMinor } = require('../services/instalments');
const { toInternational } = require('../services/whatsapp');

const teaching = ['staff', 'teacher', 'lecturer'];
const valid = (id) => (mongoose.isValidObjectId(id) ? id : null);

const examFor = async (req) => {
  const exam = await Exam.findOne({ _id: valid(req.params.examId), tenant: req.tenantId });
  if (!exam) throw fail(404, 'Exam not found');
  const offering = await CourseOffering.findOne({ _id: exam.offering, tenant: req.tenantId });
  if (teaching.includes(req.auth.role) && offering?.lecturer && String(offering.lecturer) !== String(req.auth.id)) {
    throw fail(403, 'This course is assigned to another lecturer');
  }
  return exam;
};
const classList = async (req, exam) => (await CourseRegistration.find({ tenant: req.tenantId, offering: exam.offering, status: { $in: ['registered', 'completed'] } })
  .populate('student', 'Firstname Lastname studentId').lean()).map((r) => r.student).filter(Boolean)
  .sort((a, b) => a.studentId.localeCompare(b.studentId));

const scoreSheet = handle(async (req) => {
  const exam = await examFor(req);
  const [students, results] = await Promise.all([classList(req, exam), ExamResult.find({ tenant: req.tenantId, exam: exam._id }).lean()]);
  return {
    exam: { title: exam.title, maxScore: exam.maxScore },
    students: students.map((s) => {
      const result = results.find((r) => String(r.student) === String(s._id));
      return { ...s, score: result?.score ?? null, published: Boolean(result?.published) };
    })
  };
});

// Rows are matched by student ID. Nothing is saved unless every row is valid.
const saveScores = handle(async (req) => {
  const exam = await examFor(req);
  const rows = Array.isArray(req.body?.scores) ? req.body.scores : [];
  if (!rows.length || rows.length > 1000) throw fail(400, 'Enter between 1 and 1000 scores');
  const byId = new Map((await classList(req, exam)).map((s) => [s.studentId.toUpperCase(), s]));
  const existing = await ExamResult.find({ tenant: req.tenantId, exam: exam._id }).lean();
  const isAdmin = req.auth.role === 'admin';
  const problems = [], changes = [], seen = new Set();
  for (const row of rows) {
    const studentId = String(row?.studentId || '').trim().toUpperCase();
    const student = byId.get(studentId);
    const score = Number(row?.score);
    const before = student && existing.find((r) => String(r.student) === String(student._id));
    if (!student) problems.push(`${studentId || 'Blank ID'}: not registered for this course`);
    else if (seen.has(studentId)) problems.push(`${studentId}: listed twice`);
    else if (row.score === '' || row.score == null || !Number.isFinite(score) || score < 0 || score > exam.maxScore) problems.push(`${studentId}: score must be from 0 to ${exam.maxScore}`);
    else if (before && before.score === score) { seen.add(studentId); continue; }
    else if (before?.published && !isAdmin) problems.push(`${studentId}: already released. Ask an administrator to change it.`);
    else changes.push({ student: student._id, score });
    seen.add(studentId);
  }
  if (problems.length) throw fail(400, `Nothing was saved. ${problems.slice(0, 5).join('; ')}${problems.length > 5 ? ` and ${problems.length - 5} more` : ''}`);
  if (changes.length) {
    await ExamResult.bulkWrite(changes.map(({ student, score }) => ({ updateOne: {
      filter: { tenant: req.tenantId, exam: exam._id, student },
      // Same rule as single results: lecturer marks wait for an administrator
      update: { $set: { score, published: isAdmin, publishedAt: isAdmin ? new Date() : null, gradedBy: req.auth.id } },
      upsert: true
    } })));
  }
  return { saved: changes.length, released: isAdmin };
});

const courseSlip = handle(async (req) => {
  const filter = req.auth.role === 'student' ? { _id: req.auth.id } : { studentId: String(req.query.studentId || '').trim().toUpperCase() };
  const student = await Student.findOne({ ...filter, tenant: req.tenantId }).select('Firstname Lastname studentId currentLevel');
  if (!student) throw fail(404, 'Student not found');
  const registrations = await CourseRegistration.find({ tenant: req.tenantId, student: student._id, status: 'registered' })
    .populate({ path: 'offering', populate: { path: 'course', select: 'courseId name' } })
    .populate('academicSession', 'name').populate('semester', 'name startDate').lean();
  const exams = await Exam.find({ tenant: req.tenantId, offering: { $in: registrations.map((r) => r.offering?._id).filter(Boolean) }, status: 'published' }).sort({ startsAt: 1 }).lean();
  const courses = registrations.filter((r) => r.offering?.course).map((r) => ({
    code: r.offering.course.courseId, name: r.offering.course.name, units: r.units,
    term: `${r.academicSession?.name || ''} ${r.semester?.name || ''}`.trim(),
    exams: exams.filter((e) => String(e.offering) === String(r.offering._id)).map((e) => ({ title: e.title, startsAt: e.startsAt, durationMinutes: e.durationMinutes }))
  })).sort((a, b) => a.term.localeCompare(b.term) || a.code.localeCompare(b.code));
  return { school: req.tenant?.name || '', logoUrl: req.tenant?.logoUrl || null, student, courses };
});

// ---- Unpaid fees ----
const unpaid = async (req) => {
  const invoices = await Invoice.find({ tenant: req.tenantId, student: { $ne: null }, status: { $in: ['issued', 'partially_paid', 'overdue'] } }).lean();
  const payments = await Payment.find({ tenant: req.tenantId, invoice: { $in: invoices.map((i) => i._id) }, status: 'successful' }).select('invoice amountMinor').lean();
  const paid = new Map();
  for (const p of payments) paid.set(String(p.invoice), (paid.get(String(p.invoice)) || 0) + p.amountMinor);
  const owing = new Map();
  for (const invoice of invoices) {
    const balance = invoice.amountMinor - (paid.get(String(invoice._id)) || 0);
    if (balance <= 0) continue;
    const key = `${invoice.student}:${invoice.currency}`;
    const row = owing.get(key) || { student: String(invoice.student), currency: invoice.currency, balanceMinor: 0, invoices: [], overdue: 0, remindedAt: null };
    row.balanceMinor += balance;
    row.invoices.push(invoice._id);
    if (overdueMinor(invoice, invoice.amountMinor - balance) > 0) row.overdue += 1;
    if (invoice.remindedAt && (!row.remindedAt || invoice.remindedAt > row.remindedAt)) row.remindedAt = invoice.remindedAt;
    owing.set(key, row);
  }
  return [...owing.values()];
};

const debtors = handle(async (req) => {
  const rows = await unpaid(req);
  const students = await Student.find({ tenant: req.tenantId, _id: { $in: rows.map((r) => r.student) } }).select('Firstname Lastname studentId currentLevel email phone').lean();
  const items = rows.map(({ invoices, ...row }) => {
    const s = students.find((x) => String(x._id) === row.student);
    return s && { ...row, name: `${s.Firstname} ${s.Lastname}`, studentId: s.studentId, level: s.currentLevel, email: s.email, whatsapp: toInternational(s.phone) };
  }).filter((r) => r && (!req.query.level || r.level === req.query.level)).sort((a, b) => b.balanceMinor - a.balanceMinor);
  return { items };
});

const remind = handle(async (req) => {
  const chosen = new Set((Array.isArray(req.body?.students) ? req.body.students : []).map(String));
  if (!chosen.size || chosen.size > 50) throw fail(400, 'Choose between 1 and 50 students');
  const dayAgo = new Date(Date.now() - 86400000);
  let sent = 0, skipped = 0, failed = 0;
  for (const row of (await unpaid(req)).filter((r) => chosen.has(r.student))) {
    // At most one reminder a day, so a double click cannot spam anyone
    if (row.remindedAt > dayAgo) { skipped += 1; continue; }
    await Invoice.updateMany({ _id: { $in: row.invoices }, tenant: req.tenantId }, { remindedAt: new Date() });
    const ok = await emailStudent(row.student, 'School fees reminder', `You have ${money(row.currency, row.balanceMinor)} in school fees outstanding. If you have just paid, your school may still be confirming it.`);
    if (ok) sent += 1; else failed += 1;
  }
  return { sent, skipped, failed };
});

module.exports = { scoreSheet, saveScores, courseSlip, debtors, remind };
