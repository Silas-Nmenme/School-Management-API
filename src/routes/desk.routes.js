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

module.exports = router;
