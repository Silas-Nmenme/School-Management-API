const crypto = require('crypto');
const mongoose = require('mongoose');
const Attendance = require('../models/attendance.schema');
const Session = require('../models/attendance-session.schema');
const CourseOffering = require('../models/course-offering.schema');
const CourseRegistration = require('../models/course-registration.schema');
const { handle, fail, whole } = require('./platform.controller');
const { notifyStudents } = require('../services/notify-students');

const teaching = ['staff', 'teacher', 'lecturer'];
const valid = (id) => (mongoose.isValidObjectId(id) ? id : null);

// A lecturer may only act on their own course when one has been assigned
const offeringFor = async (req, id) => {
  const offering = await CourseOffering.findOne({ _id: valid(id), tenant: req.tenantId });
  if (!offering) throw fail(404, 'Course offering not found');
  if (teaching.includes(req.auth.role) && offering.lecturer && String(offering.lecturer) !== String(req.auth.id)) {
    throw fail(403, 'This course is assigned to another lecturer');
  }
  return offering;
};
const sessionFor = async (req) => {
  const session = await Session.findOne({ _id: valid(req.params.id), tenant: req.tenantId });
  if (!session) throw fail(404, 'Attendance session not found');
  return session;
};
const registered = (req, offering, student) => CourseRegistration.exists({ tenant: req.tenantId, offering, student, status: 'registered' });
const save = (session, student, status) => Attendance.updateOne(
  { tenant: session.tenant, offering: session.offering, student, date: session.opensAt },
  { $setOnInsert: { status } },
  { upsert: true }
);

const courses = handle(async (req) => {
  const student = req.auth.role === 'student';
  const filter = { tenant: req.tenantId };
  if (student) filter._id = { $in: await CourseRegistration.distinct('offering', { tenant: req.tenantId, student: req.auth.id, status: 'registered' }) };
  else if (teaching.includes(req.auth.role)) filter.$or = [{ lecturer: req.auth.id }, { lecturer: null }];
  const offerings = await CourseOffering.find(filter).populate('course', 'courseId name').limit(500).lean();
  const open = await Session.find({ tenant: req.tenantId, offering: { $in: offerings.map((o) => o._id) }, closesAt: { $gt: new Date() } }).lean();
  const mine = student ? await Attendance.find({ tenant: req.tenantId, student: req.auth.id }).select('offering date status').lean() : [];
  return {
    courses: offerings.map((o) => {
      const session = open.find((s) => String(s.offering) === String(o._id));
      const records = mine.filter((r) => String(r.offering) === String(o._id));
      return {
        offering: o._id,
        code: o.course?.courseId,
        name: o.course?.name,
        session: session && { _id: session._id, closesAt: session.closesAt, needsCode: Boolean(session.code), ...(!student && { classCode: session.code }) },
        marked: Boolean(session && records.some((r) => r.date.getTime() === session.opensAt.getTime())),
        attended: records.filter((r) => ['present', 'late'].includes(r.status)).length
      };
    })
  };
});

const openSession = handle(async (req) => {
  const offering = await offeringFor(req, req.body?.offering);
  const minutes = whole(req.body?.minutes ?? 15, 1, 240, 'Minutes');
  const opensAt = new Date();
  if (await Session.exists({ tenant: req.tenantId, offering: offering._id, closesAt: { $gt: opensAt } })) throw fail(409, 'Attendance is already open for this course');
  const session = await Session.create({ tenant: req.tenantId, offering: offering._id, opensAt, closesAt: new Date(opensAt.getTime() + minutes * 60000), code: req.body?.requireCode ? String(crypto.randomInt(1000, 10000)) : null });
  const students = await CourseRegistration.distinct('student', { tenant: req.tenantId, offering: offering._id, status: 'registered' });
  await notifyStudents(req.tenantId, students, 'Attendance is open', `Mark your attendance within ${minutes} minutes.`);
  return { session };
});

const closeSession = handle(async (req) => {
  const session = await sessionFor(req);
  await offeringFor(req, session.offering);
  session.closesAt = new Date();
  await session.save();
  return { session };
});

const mark = handle(async (req) => {
  const session = await sessionFor(req);
  const now = new Date();
  if (now > session.closesAt) throw fail(409, 'Attendance for this class has closed');
  if (!await registered(req, session.offering, req.auth.id)) throw fail(403, 'You are not registered for this course');
  if (session.code && String(req.body?.code || '').trim() !== session.code) throw fail(400, 'That class code is not correct');
  await save(session, req.auth.id, 'present');
  return { marked: true };
});

const roster = handle(async (req) => {
  const session = await sessionFor(req);
  await offeringFor(req, session.offering);
  const [registrations, records] = await Promise.all([
    CourseRegistration.find({ tenant: req.tenantId, offering: session.offering, status: 'registered' }).populate('student', 'Firstname Lastname studentId').lean(),
    Attendance.find({ tenant: req.tenantId, offering: session.offering, date: session.opensAt }).lean()
  ]);
  return {
    students: registrations.filter((r) => r.student).map((r) => ({
      ...r.student,
      status: records.find((a) => String(a.student) === String(r.student._id))?.status || null
    }))
  };
});

// For a student without a working phone: the lecturer picks them from the class list
const markFor = handle(async (req) => {
  const session = await sessionFor(req);
  await offeringFor(req, session.offering);
  const student = valid(req.params.studentId);
  if (!student || !await registered(req, session.offering, student)) throw fail(404, 'Student is not registered for this course');
  await save(session, student, 'present');
  return { marked: true };
});

// Stops guessing of the 4 digit class code
const attempts = new Map();
const limitedMark = (req, res) => {
  const key = `${req.auth.id}:${req.params.id}`;
  const count = (attempts.get(key) || 0) + 1;
  attempts.set(key, count);
  if (attempts.size > 10000) attempts.clear();
  if (count > 8) return res.status(429).json({ success: false, message: 'Too many attempts. Ask your lecturer to mark you.' });
  return mark(req, res);
};

module.exports = { courses, openSession, closeSession, mark: limitedMark, roster, markFor };
