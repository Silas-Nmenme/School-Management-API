const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireActiveSubscription, requireFeature } = require('../middlewares/subscription');
const { requireTenant } = require('../middlewares/tenant');
const {
  createExam,
  listExams,
  listExamAttempts,
  getExamAttempt,
  startExamAttempt,
  saveExamResultDraft,
  submitExamResultsForApproval,
  listPublishedResults
} = require('../controller/exams.controller');

const paper = require('../controller/exam-paper.controller');

const router = express.Router();
const academicStaff = [isAuthenticated, requireRole('admin', 'superadmin', 'staff', 'teacher', 'lecturer', 'exam_officer')];
const examOfficer = [isAuthenticated, requireRole('exam_officer'), requireTenant, requireActiveSubscription, requireFeature('exams')];

router.post('/', ...academicStaff, requireActiveSubscription, requireFeature('exams'), createExam);
router.get('/', isAuthenticated, requireActiveSubscription, requireFeature('exams'), listExams);
router.get('/attempts', ...examOfficer, listExamAttempts);
router.get('/attempts/:attemptId', ...examOfficer, getExamAttempt);
router.post('/:examId/attempts', isAuthenticated, requireRole('student'), requireActiveSubscription, requireFeature('exams'), startExamAttempt);
router.post('/attempts/:attemptId/submit', isAuthenticated, requireRole('student'), requireActiveSubscription, requireFeature('exams'), paper.submit);
router.post('/results', isAuthenticated, requireRole('exam_officer'), requireTenant, requireActiveSubscription, requireFeature('exams'), saveExamResultDraft);
router.post('/results/submit-for-approval', isAuthenticated, requireRole('exam_officer'), requireTenant, requireActiveSubscription, requireFeature('exams'), submitExamResultsForApproval);
router.get('/results/published', isAuthenticated, requireActiveSubscription, requireFeature('exams'), listPublishedResults);

const teacher = [...academicStaff, requireTenant, requireActiveSubscription, requireFeature('exams')];
const candidate = [isAuthenticated, requireRole('student'), requireTenant, requireActiveSubscription, requireFeature('exams')];
router.get('/:examId/questions', ...examOfficer, paper.getQuestions);
router.put('/:examId/questions', ...examOfficer, paper.saveQuestions);
router.patch('/:examId', ...teacher, paper.updateExam);
router.get('/:examId/marking', ...examOfficer, paper.marking);
router.post('/attempts/:attemptId/mark', ...examOfficer, paper.mark);
router.get('/attempts/:attemptId/paper', ...candidate, paper.paper);
router.post('/attempts/:attemptId/left', ...candidate, paper.leftTab);
router.patch('/attempts/:attemptId/answers', ...candidate, paper.saveAnswers);

module.exports = router;
