const router = require('express').Router();
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireTenant } = require('../middlewares/tenant');
const { requireActiveSubscription, requireFeature } = require('../middlewares/subscription');
const tools = require('../controller/school-tools.controller');

router.get('/notifications', isAuthenticated, requireRole('student'), requireTenant, tools.listNotifications);
router.post('/notifications/read', isAuthenticated, requireRole('student'), requireTenant, tools.readNotifications);
router.get('/students/export', isAuthenticated, requireRole('admin', 'registrar'), requireTenant, requireActiveSubscription, requireFeature('bulk_tools'), tools.exportStudents);
router.post('/students/import', isAuthenticated, requireRole('admin', 'registrar'), requireTenant, requireActiveSubscription, requireFeature('bulk_tools'), tools.importStudents);

const a = require('../controller/assessment.controller');
const { requireFeature } = require('../middlewares/subscription');
const signedIn = [isAuthenticated, requireTenant, requireActiveSubscription];
const teachers = requireRole('admin', 'staff', 'teacher', 'lecturer', 'exam_officer');
const bursary = requireRole('admin', 'finance');
router.get('/scores/:examId', ...signedIn, teachers, requireFeature('exams'), a.scoreSheet);
router.post('/scores/:examId', ...signedIn, teachers, requireFeature('exams'), a.saveScores);
router.get('/course-slip', ...signedIn, requireRole('student', 'admin', 'registrar', 'exam_officer'), requireFeature('exams'), a.courseSlip);
router.get('/debtors', ...signedIn, bursary, a.debtors);
router.post('/debtors/remind', ...signedIn, bursary, a.remind);

const reports = require('../controller/reports.controller');
router.get('/attendance-report', ...signedIn, teachers, requireFeature('reports'), reports.attendanceReport);
router.put('/logo', isAuthenticated, requireRole('admin'), requireTenant, require('../controller/account.controller').saveLogo);

const p = require('../controller/profile.controller');
const studentSelf = [isAuthenticated, requireRole('student'), requireTenant];
router.get('/id-card', ...studentSelf, p.idCard);
router.put('/photo', ...studentSelf, p.savePhoto);
router.put('/whatsapp', ...studentSelf, p.saveWhatsApp);

const keep = require('../controller/retention.controller');
router.get('/retention', isAuthenticated, requireRole('admin'), requireTenant, keep.preview);
router.put('/retention', isAuthenticated, requireRole('admin'), requireTenant, keep.save);
router.post('/retention/run', isAuthenticated, requireRole('admin'), requireTenant, keep.run);
router.post('/cron/retention', keep.cron);

module.exports = router;
