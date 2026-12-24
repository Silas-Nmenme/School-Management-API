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

module.exports = router;
