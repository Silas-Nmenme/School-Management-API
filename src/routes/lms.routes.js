const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireActiveSubscription, requireFeature } = require('../middlewares/subscription');
const {
  recordAttendance,
  listAttendance,
  createAssignment,
  listAssignments,
  submitAssignment,
  gradeSubmission,
  listSubmissions,
  uploadCourseMaterial,
  listCourseMaterials
} = require('../controller/lms.controller');

const router = express.Router();
const academicStaff = [isAuthenticated, requireRole('admin', 'superadmin', 'staff', 'teacher', 'lecturer')];

router.post('/attendance', ...academicStaff, requireActiveSubscription, requireFeature('attendance'), recordAttendance);
router.get('/attendance', isAuthenticated, requireActiveSubscription, listAttendance);

router.post('/assignments', ...academicStaff, requireActiveSubscription, requireFeature('assignments'), createAssignment);
router.get('/assignments', isAuthenticated, requireActiveSubscription, listAssignments);
router.post('/submissions', isAuthenticated, requireRole('student'), requireActiveSubscription, requireFeature('assignments'), submitAssignment);
router.patch('/submissions/:submissionId/grade', ...academicStaff, requireActiveSubscription, requireFeature('assignments'), gradeSubmission);
router.get('/submissions', isAuthenticated, requireActiveSubscription, listSubmissions);

router.post('/materials', ...academicStaff, requireActiveSubscription, requireFeature('lms'), uploadCourseMaterial);
router.get('/materials', isAuthenticated, requireActiveSubscription, listCourseMaterials);

const a = require('../controller/attendance.controller');
const d = require('../controller/lms-download.controller');
const studentOnly = [isAuthenticated, requireRole('student'), requireActiveSubscription];
router.get('/attendance/courses', isAuthenticated, requireActiveSubscription, a.courses);
router.post('/attendance/sessions', ...academicStaff, requireActiveSubscription, requireFeature('attendance'), a.openSession);
router.post('/attendance/sessions/:id/close', ...academicStaff, requireActiveSubscription, a.closeSession);
router.get('/attendance/sessions/:id', ...academicStaff, requireActiveSubscription, a.roster);
router.post('/attendance/sessions/:id/mark', ...studentOnly, requireFeature('attendance'), a.mark);
router.post('/attendance/sessions/:id/students/:studentId', ...academicStaff, requireActiveSubscription, a.markFor);
router.get('/materials/:id/download', isAuthenticated, requireActiveSubscription, d.material);
router.get('/submissions/:id/download', isAuthenticated, requireActiveSubscription, d.submission);

module.exports = router;
