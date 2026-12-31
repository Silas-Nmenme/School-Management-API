const mongoose = require('mongoose');
const Invoice = require('../models/invoice.schema');
const CourseOffering = require('../models/course-offering.schema');
const CourseRegistration = require('../models/course-registration.schema');
const Attendance = require('../models/attendance.schema');
const Session = require('../models/attendance-session.schema');
const { PlatformPayment } = require('../models/platform.schema');
const { handle, fail, whole } = require('./platform.controller');

const valid = (id) => (mongoose.isValidObjectId(id) ? id : null);

const setInstalments = handle(async (req) => {
  const invoice = await Invoice.findOne({ _id: valid(req.params.invoiceId), tenant: req.tenantId, status: { $in: ['issued', 'partially_paid', 'overdue'] } });
  if (!invoice) throw fail(404, 'Unpaid invoice not found');
  const count = whole(req.body?.count, 1, 12, 'Number of parts');
  if (count === 1) {
    invoice.installments = [];
  } else {
    const first = new Date(req.body?.firstDue);
    if (Number.isNaN(first.getTime())) throw fail(400, 'Choose the first due date');
    const days = whole(req.body?.intervalDays, 7, 180, 'Days between parts');
    const each = Math.floor(invoice.amountMinor / count);
    // The first part takes the leftover kobo, so the parts add up exactly
    invoice.installments = Array.from({ length: count }, (_, i) => ({ dueAt: new Date(first.getTime() + i * days * 86400000), amountMinor: i ? each : invoice.amountMinor - each * (count - 1) }));
    invoice.dueAt = invoice.installments.at(-1).dueAt;
  }
  await invoice.save();
  return { installments: invoice.installments };
});

const attendanceReport = handle(async (req) => {
  const offering = await CourseOffering.findOne({ _id: valid(req.query.offering), tenant: req.tenantId });
  if (!offering) throw fail(404, 'Course offering not found');
  if (['staff', 'teacher', 'lecturer'].includes(req.auth.role) && offering.lecturer && String(offering.lecturer) !== String(req.auth.id)) throw fail(403, 'This course is assigned to another lecturer');
  const threshold = whole(req.query.threshold ?? 75, 1, 100, 'Required percentage');
  const filter = { tenant: req.tenantId, offering: offering._id };
  const [registrations, records, sessions] = await Promise.all([
    CourseRegistration.find({ ...filter, status: { $in: ['registered', 'completed'] } }).populate('student', 'Firstname Lastname studentId').lean(),
    Attendance.find(filter).select('student date status').lean(),
    Session.find(filter).select('opensAt').lean()
  ]);
  // A class counts if it took attendance, even when nobody marked it
  const held = new Set([...sessions.map((s) => s.opensAt.getTime()), ...records.map((r) => r.date.getTime())]).size;
  const students = registrations.filter((r) => r.student).map(({ student }) => {
    const attended = records.filter((r) => String(r.student) === String(student._id) && ['present', 'late'].includes(r.status)).length;
    const percent = held ? Math.round((attended / held) * 100) : null;
    return { studentId: student.studentId, name: `${student.Firstname} ${student.Lastname}`, attended, percent, low: percent !== null && percent < threshold };
  }).sort((a, b) => (a.percent ?? 0) - (b.percent ?? 0));
  return { held, threshold, students };
});

// Super admin only: money schools paid to the platform. Dates are Lagos days.
const revenue = handle(async (req) => {
  const from = new Date(`${req.query.from}T00:00:00+01:00`), to = new Date(`${req.query.to}T23:59:59.999+01:00`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) throw fail(400, 'Choose a valid date range');
  const rows = await PlatformPayment.find({ paidAt: { $gte: from, $lte: to } }).sort({ paidAt: 1 }).limit(10000).populate('tenant', 'name').lean();
  return { payments: rows.map((p) => ({ date: p.paidAt, school: p.tenant?.name || '', plan: p.plan, months: p.months, method: p.method, reference: p.reference, currency: p.currency, amountMinor: p.amountMinor })) };
});

module.exports = { setInstalments, attendanceReport, revenue };
