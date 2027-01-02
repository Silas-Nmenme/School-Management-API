const express = require('express');
const { rateLimit } = require('../middlewares/rate-limit');
const router = express.Router();
const {
    addStudent, editStudent, deleteStudent, getAllStudents,
    addStaff, editStaff, deleteStaff, getAllStaff,
    addCourse, editCourse, deleteCourse, getAllCourses, getCourseById,
    generateStudentReport, generateCourseAnalytics,
    getDashboardOverview,
    getAllApplications, getRecentApplications, getApplicationById, getApplicationDocument, updateApplicationStatus, resendAcceptedApplicationCredentials, getApplicationsByStatus,
    adminLogin, getSettings, updateSettings
} = require('../controller/admins.controller.js');
const {isAuthenticated, requireRole} = require('../middlewares/isAuth.js');
const { requireActiveSubscription, requireFeature, requireResourceLimit } = require('../middlewares/subscription');

const adminOnly = [isAuthenticated, requireRole('admin', 'superadmin')];
const anyAdmin = [isAuthenticated, requireRole('admin', 'superadmin', 'moderator')];
// Admissions and student records are also the registrar's job
const registry = [isAuthenticated, requireRole('admin', 'superadmin', 'moderator', 'registrar')];

// Student Management Routes
router.post('/add-student', ...adminOnly, requireActiveSubscription, requireResourceLimit('students'), addStudent);
router.put('/edit-student/:id', ...adminOnly, editStudent);
router.delete('/delete-student/:id', ...adminOnly, deleteStudent);
router.get('/get-all-students', ...registry, getAllStudents);

// Staff Management Routes
router.post('/add-staff', ...adminOnly, requireActiveSubscription, requireResourceLimit('staff'), addStaff);
router.put('/edit-staff/:staffId', ...adminOnly, editStaff);
router.delete('/delete-staff/:staffId', ...adminOnly, deleteStaff);
router.get('/get-all-staff', ...anyAdmin, getAllStaff);

// Course Management Routes
router.post('/add-course', ...adminOnly, requireActiveSubscription, requireResourceLimit('courses'), addCourse);
router.put('/edit-course/:courseId', ...adminOnly, editCourse);
router.delete('/delete-course/:courseId', ...adminOnly, deleteCourse);
router.get('/get-all-courses', ...anyAdmin, getAllCourses);
router.get('/get-course/:courseId', ...anyAdmin, getCourseById);

// Reports Routes
router.get('/reports/students', ...anyAdmin, requireActiveSubscription, requireFeature('reports'), generateStudentReport);
router.get('/reports/courses', ...anyAdmin, requireActiveSubscription, requireFeature('reports'), generateCourseAnalytics);


// Dashboard Routes
router.get('/dashboard/overview', ...anyAdmin, getDashboardOverview);

// Applications Management Routes
router.get('/applications', ...registry, getAllApplications);
router.get('/applications/recent', ...registry, getRecentApplications);
router.get('/applications/:applicationId', ...registry, getApplicationById);
router.get('/applications/:applicationId/documents/:type', ...registry, getApplicationDocument);
router.put('/applications/:applicationId/status', ...registry, updateApplicationStatus);
router.post('/applications/:applicationId/credentials/resend', ...adminOnly, resendAcceptedApplicationCredentials);
router.get('/applications/filter/:status', ...registry, getApplicationsByStatus);
router.get('/settings', ...anyAdmin, getSettings);
router.put('/settings', ...adminOnly, updateSettings);

// Admin Authentication Routes
router.post('/login', rateLimit(), requireActiveSubscription, adminLogin);

module.exports = router;
