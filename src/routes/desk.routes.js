// Support desk (students and staff) and the lecturer's class lists.
const router = require('express').Router();
const mongoose = require('mongoose');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireTenant } = require('../middlewares/tenant');
const Support = require('../models/support.schema');
const Offering = require('../models/course-offering.schema');
const Registration = require('../models/course-registration.schema');
require('../models/course.schema');
require('../models/student.schema');

const handlers = ['admin', 'staff', 'teacher', 'administrator'];
const run = (work) => async (req, res) => {
  try {
    await work(req, res);
  } catch (error) {
    console.error('Desk error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

router.use(isAuthenticated, requireTenant);

router.get('/support/mine', requireRole('student'), run(async (req, res) => {
  res.json({ tickets: await Support.find({ tenant: req.tenantId, studentId: req.auth.id }).sort({ createdAt: -1 }).limit(100) });
}));

router.get('/support', requireRole(...handlers), run(async (req, res) => {
  res.json({ tickets: await Support.find({ tenant: req.tenantId }).sort({ updatedAt: -1 }).limit(200) });
}));

router.post('/support/:id/reply', requireRole(...handlers), run(async (req, res) => {
  const body = String(req.body?.message || '').trim().slice(0, 4000);
  const status = req.body?.status;
  if (!mongoose.isValidObjectId(req.params.id) || !body || !['In Progress', 'Resolved', 'Closed'].includes(status)) {
    return res.status(400).json({ message: 'Write a reply and choose a status' });
  }
  const ticket = await Support.findOneAndUpdate(
    { _id: req.params.id, tenant: req.tenantId },
    { $set: { status }, $push: { replies: { name: req.auth.email || 'School staff', body } } },
    { new: true }
  );
  if (!ticket) return res.status(404).json({ message: 'Request not found' });
  res.json({ ticket });
}));

router.get('/my-courses', requireRole('lecturer', 'teacher', 'staff'), run(async (req, res) => {
  const offerings = await Offering.find({ tenant: req.tenantId, lecturer: req.auth.id }).populate('course', 'courseId name').lean();
  const registrations = await Registration.find({ tenant: req.tenantId, offering: { $in: offerings.map((o) => o._id) }, status: 'registered' })
    .populate('student', 'Firstname Lastname studentId email').lean();
  res.json({
    courses: offerings.map((o) => ({
      code: o.course?.courseId,
      name: o.course?.name,
      status: o.status,
      students: registrations.filter((r) => r.student && String(r.offering) === String(o._id)).map((r) => r.student)
    }))
  });
}));

<<<<<<< HEAD
=======
<<<<<<< HEAD
>>>>>>> 4b61d9295ddecf3d2b395b36534f0592bd930519
const Result = require('../models/exam-result.schema');
const Student = require('../models/student.schema');
const { buildTranscript } = require('../services/transcript');
require('../models/exam.schema');
require('../models/academic-session.schema');
require('../models/semester.schema');

router.get('/results/pending', requireRole('admin'), run(async (req, res) => {
  const results = await Result.find({ tenant: req.tenantId, published: false }).sort({ updatedAt: 1 }).limit(500)
    .populate('exam', 'title maxScore').populate('student', 'Firstname Lastname studentId');
  res.json({ results });
}));

router.post('/results/approve', requireRole('admin'), run(async (req, res) => {
  const items = (Array.isArray(req.body?.results) ? req.body.results : []).filter((r) => mongoose.isValidObjectId(r?.id));
  if (!items.length) return res.status(400).json({ message: 'Select at least one result' });
  // Matching the score means a mark changed after the admin looked at it is not approved
  const outcome = await Result.bulkWrite(items.map(({ id, score }) => ({ updateOne: {
    filter: { _id: id, tenant: req.tenantId, published: false, score: Number(score) },
    update: { $set: { published: true, publishedAt: new Date() } }
  } })));
  res.json({ approved: outcome.modifiedCount });
}));

router.get('/transcript', requireRole('student', 'admin'), run(async (req, res) => {
  const filter = req.auth.role === 'student' ? { _id: req.auth.id } : { studentId: String(req.query.studentId || '') };
  const student = await Student.findOne({ ...filter, tenant: req.tenantId }).select('Firstname Lastname studentId');
  if (!student) return res.status(404).json({ message: 'Student not found' });
  const results = await Result.find({ tenant: req.tenantId, student: student._id }).populate({
    path: 'exam', select: 'maxScore offering',
    populate: { path: 'offering', populate: [{ path: 'course', select: 'courseId name creditUnits' }, { path: 'academicSession', select: 'name' }, { path: 'semester', select: 'name startDate' }] }
  }).lean();
  res.json({ student, ...buildTranscript(results) });
}));

<<<<<<< HEAD
=======
=======
>>>>>>> 33ab8da5159e0514899209041c664397e5e5c33a
>>>>>>> 4b61d9295ddecf3d2b395b36534f0592bd930519
module.exports = router;
