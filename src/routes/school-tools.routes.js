const router = require('express').Router();
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireTenant } = require('../middlewares/tenant');
const { requireActiveSubscription } = require('../middlewares/subscription');
const tools = require('../controller/school-tools.controller');

router.get('/notifications', isAuthenticated, requireRole('student'), requireTenant, tools.listNotifications);
router.post('/notifications/read', isAuthenticated, requireRole('student'), requireTenant, tools.readNotifications);
router.post('/students/import', isAuthenticated, requireRole('admin'), requireTenant, requireActiveSubscription, tools.importStudents);

module.exports = router;
