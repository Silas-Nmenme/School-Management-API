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

router.post('/sessions', ...adminOnly, requireActiveSubscription, createAcademicSession);
router.get('/sessions', listAcademicSessions);
router.post('/semesters', ...adminOnly, requireActiveSubscription, createSemester);
router.get('/semesters', listSemesters);
router.post('/programmes', ...adminOnly, requireActiveSubscription, createProgramme);
router.get('/programmes', listProgrammes);
router.post('/offerings', ...adminOnly, requireActiveSubscription, createCourseOffering);
router.get('/offerings', listCourseOfferings);

router.post(
  '/registrations',
  isAuthenticated,
  requireRole('student'),
  requireActiveSubscription,
  registerForOffering
);
router.get(
  '/registrations',
  ...academicAdmin,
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
