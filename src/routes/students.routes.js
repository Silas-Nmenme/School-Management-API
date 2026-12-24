const express = require('express');
const {  registerStudent, loginStudent, forgetPassword, verifyOtp, resetPassword, logoutStudent, getStudentCount, getProfile, updateProfile, getCourses, getGrades, getExams, getRecentActivity, registerForCourse, unregisterForCourse, registerForExams, clearExamRegistrations, getLibraryResources, submitSupportRequest } = require('../controller/students.controller.js');
const { isAuthenticated } = require('../middlewares/isAuth.js');
const { requireRole } = require('../middlewares/isAuth.js');
const { requireActiveSubscription, requireResourceLimit } = require('../middlewares/subscription');
const { rateLimit } = require('../middlewares/rate-limit');
const router = express.Router();

const studentOnly = [isAuthenticated, requireRole('student')];



router.post('/register', requireActiveSubscription, requireResourceLimit('students'), registerStudent);
router.post('/login', rateLimit({ max: 10 }), requireActiveSubscription, loginStudent);
router.post('/forget-password', rateLimit({ max: 5 }), forgetPassword);
router.post('/verify-otp', rateLimit({ max: 5 }), verifyOtp);
router.put('/reset-password/:studentId', resetPassword);
router.post('/logout', logoutStudent);
router.get('/student-count', getStudentCount);

// New dashboard routes
router.get('/profile', ...studentOnly, getProfile);
router.put('/profile', ...studentOnly, updateProfile);
router.get('/courses', ...studentOnly, getCourses);
router.get('/grades', ...studentOnly, getGrades);
router.get('/exams', ...studentOnly, getExams);
router.get('/recent-activity', ...studentOnly, getRecentActivity);
router.post('/courses/register', ...studentOnly, registerForCourse);
router.delete('/courses/unregister', ...studentOnly, unregisterForCourse);
router.post('/exams/register', ...studentOnly, registerForExams);
router.delete('/exams/clear', ...studentOnly, clearExamRegistrations);
router.get('/library', ...studentOnly, getLibraryResources);
router.post('/support', ...studentOnly, submitSupportRequest);

module.exports = router
