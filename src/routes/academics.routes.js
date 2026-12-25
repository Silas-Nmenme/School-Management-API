const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireActiveSubscription } = require('../middlewares/subscription');
const {
  createAcademicSession,
  listAcademicSessions,
  createSemester,
  listSemesters,
  createProgramme,
  listProgrammes,
  createCourseOffering,
  listCourseOfferings,
  registerForOffering,
  approveCourseRegistration,
  listCourseRegistrations
} = require('../controller/academics.controller');

const router = express.Router();
const adminOnly = [isAuthenticated, requireRole('admin', 'superadmin')];
const academicAdmin = [isAuthenticated, requireRole('admin', 'superadmin', 'staff', 'teacher')];
const academicViewer = [isAuthenticated, requireRole('admin', 'superadmin', 'staff', 'teacher', 'lecturer', 'student')];

router.post('/sessions', ...adminOnly, requireActiveSubscription, createAcademicSession);
router.get('/sessions', ...academicViewer, listAcademicSessions);
router.post('/semesters', ...adminOnly, requireActiveSubscription, createSemester);
router.get('/semesters', ...academicViewer, listSemesters);
router.post('/programmes', ...adminOnly, requireActiveSubscription, createProgramme);
router.get('/programmes', ...academicViewer, listProgrammes);
router.post('/offerings', ...adminOnly, requireActiveSubscription, createCourseOffering);
router.get('/offerings', ...academicViewer, listCourseOfferings);

router.post(
  '/registrations',
  isAuthenticated,
  requireRole('student'),
  requireActiveSubscription,
  registerForOffering
);
router.get(
  '/registrations',
  isAuthenticated,
  requireRole('admin', 'superadmin', 'staff', 'teacher', 'student'),
  requireActiveSubscription,
  listCourseRegistrations
);
router.patch(
  '/registrations/:registrationId/approve',
  ...academicAdmin,
  requireActiveSubscription,
  approveCourseRegistration
);

module.exports = router;
