const express = require('express');
const {  loginStudent, changeStudentPassword, forgetPassword, verifyOtp, resetPassword, logoutStudent, getStudentCount, getProfile, updateProfile, getCourses, getGrades, getExams, getRecentActivity, registerForCourse, unregisterForCourse, registerForExams, clearExamRegistrations, getLibraryResources, submitSupportRequest } = require('../controller/students.controller.js');
const { isAuthenticated } = require('../middlewares/isAuth.js');
const { requireRole } = require('../middlewares/isAuth.js');
const { requireActiveSubscription, requireFeature } = require('../middlewares/subscription');
const { rateLimit } = require('../middlewares/rate-limit');
const router = express.Router();

const studentOnly = [isAuthenticated, requireRole('student')];



router.post('/register', (req, res) => res.status(410).json({
  message: 'Student accounts are created by the school after admission is accepted. Apply through your school portal.'
}));
router.post('/login', rateLimit({ max: 10 }), requireActiveSubscription, loginStudent);
router.post('/change-password', isAuthenticated, requireRole('student'), changeStudentPassword);
router.post('/forget-password', rateLimit({ max: 5 }), forgetPassword);
router.post('/verify-otp',rateLimit({ max: 5 }), verifyOtp);
router.put('/reset-password/:studentId', rateLimit({ max: 10 }), resetPassword);
router.post('/logout', logoutStudent);
router.get('/student-count', getStudentCount);

// New dashboard routes
router.get('/profile', ...studentOnly, getProfile);
router.put('/profile', ...studentOnly, updateProfile);
router.get('/courses', ...studentOnly, getCourses);
router.get('/grades', ...studentOnly, requireActiveSubscription, requireFeature('exams'), getGrades);
router.get('/exams', ...studentOnly, requireActiveSubscription, requireFeature('exams'), getExams);
router.get('/recent-activity', ...studentOnly, getRecentActivity);
router.post('/courses/register', ...studentOnly, registerForCourse);
router.delete('/courses/unregister', ...studentOnly, unregisterForCourse);
router.post('/exams/register', ...studentOnly, requireActiveSubscription, requireFeature('exams'), registerForExams);
router.delete('/exams/clear', ...studentOnly, requireActiveSubscription, requireFeature('exams'), clearExamRegistrations);
router.get('/library', ...studentOnly, getLibraryResources);
router.post('/support', ...studentOnly, submitSupportRequest);

module.exports = router
