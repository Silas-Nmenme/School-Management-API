const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireActiveSubscription, requireFeature } = require('../middlewares/subscription');
const {
  createExam,
  listExams,
  startExamAttempt,
  submitExamAttempt,
  publishExamResult,
  listPublishedResults
} = require('../controller/exams.controller');

const router = express.Router();
const academicStaff = [isAuthenticated, requireRole('admin', 'superadmin', 'staff', 'teacher', 'lecturer')];

router.post('/', ...academicStaff, requireActiveSubscription, requireFeature('exams'), createExam);
router.get('/', isAuthenticated, requireActiveSubscription, requireFeature('exams'), listExams);
router.post('/:examId/attempts', isAuthenticated, requireRole('student'), requireActiveSubscription, requireFeature('exams'), startExamAttempt);
router.post('/attempts/:attemptId/submit', isAuthenticated, requireRole('student'), requireActiveSubscription, requireFeature('exams'), submitExamAttempt);
router.post('/results', ...academicStaff, requireActiveSubscription, requireFeature('exams'), publishExamResult);
router.get('/results/published', isAuthenticated, requireActiveSubscription, requireFeature('exams'), listPublishedResults);

module.exports = router;
