const express = require('express');
const { rateLimit } = require('../middlewares/rate-limit');
const router = express.Router();
const { staffLogin, getStaffDashboard, listStudentsForStaff, updateStudentRecord, listTeamMembers, changeOwnPassword, changeStaffPassword } = require('../controller/staff.controller.js');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth.js');
const { requireActiveSubscription } = require('../middlewares/subscription');

const staffAccountRoles = ['staff', 'teacher', 'administrator', 'lecturer', 'finance', 'librarian', 'registrar', 'exam_officer'];
const staffOnly = [isAuthenticated, requireRole('staff', 'teacher', 'administrator')];
const staffAccountOnly = [isAuthenticated, requireRole(...staffAccountRoles)];

// Staff authentication
router.post('/login', rateLimit(), requireActiveSubscription, staffLogin);

// Staff dashboard (requires auth)
router.get('/dashboard', ...staffOnly, getStaffDashboard);

// Students (staff-limited)
router.get('/students', ...staffOnly, listStudentsForStaff);
router.put('/students/:id', ...staffOnly, updateStudentRecord);

// Team
router.get('/team', ...staffOnly, listTeamMembers);

// Change own password
router.post('/change-password', ...staffAccountOnly, changeOwnPassword);

// Change password for a staff (staff themselves OR admin) — moved from admin routes
router.put('/:staffId/change-password', isAuthenticated, changeStaffPassword);

module.exports = router;
