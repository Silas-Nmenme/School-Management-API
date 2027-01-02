const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireActiveSubscription, requireResourceLimit } = require('../middlewares/subscription');
const { requireTenant } = require('../middlewares/tenant');
const {
  createAcademicSession,
  listAcademicSessions,
  createSemester,
  listSemesters,
  createProgramme,
  listProgrammes,
  listCurriculumCourses,
  createCurriculumCourse,
  updateCurriculumCourse,
  deactivateCurriculumCourse,
  createCourseOffering,
  listCourseOfferings,
  registerForOffering,
  approveCourseRegistration,
  listCourseRegistrations
} = require('../controller/academics.controller');

const router = express.Router();
const adminOnly = [isAuthenticated, requireRole('admin', 'superadmin')];
const academicAdmin = [isAuthenticated, requireRole('admin', 'superadmin', 'staff', 'teacher')];
const academicViewer = [isAuthenticated, requireRole('admin', 'superadmin', 'staff', 'teacher', 'lecturer', 'student', 'registrar', 'exam_officer')];
const courseViewer = [...academicViewer, requireTenant];
const schoolSubjects = require('../controller/school-subjects.controller');
const { requireSchoolType } = require('../middlewares/school-type');

router.get('/courses', ...courseViewer, listCurriculumCourses);
router.get('/subjects', ...courseViewer, schoolSubjects.listSubjects);
router.post('/seed-subjects', ...adminOnly, requireTenant, requireActiveSubscription, schoolSubjects.seedSubjects);
router.post('/courses', ...adminOnly, requireTenant, requireActiveSubscription, requireResourceLimit('courses'), createCurriculumCourse);
router.put('/courses/:courseId', ...adminOnly, requireTenant, requireActiveSubscription, updateCurriculumCourse);
router.patch('/courses/:courseId/deactivate', ...adminOnly, requireTenant, requireActiveSubscription, deactivateCurriculumCourse);
router.post('/seed-curriculum', ...adminOnly, requireTenant, requireActiveSubscription, requireSchoolType('higher_education'), require('../controller/curriculum-seed.controller'));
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
  requireRole('admin', 'superadmin', 'staff', 'teacher', 'student', 'registrar', 'exam_officer'),
  requireActiveSubscription,
  listCourseRegistrations
);
router.patch(
  '/registrations/:registrationId/approve',
  isAuthenticated,
  requireRole('admin', 'superadmin', 'staff', 'teacher', 'registrar'),
  requireActiveSubscription,
  approveCourseRegistration
);

module.exports = router;
