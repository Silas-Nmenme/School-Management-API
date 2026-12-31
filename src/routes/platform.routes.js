const router = require('express').Router();
const { requireSuperAdmin } = require('../middlewares/superadmin');
const c = require('../controller/platform.controller');

router.use(requireSuperAdmin);
router.get('/charts', c.charts);
router.get('/schools/:tenantId', c.details);
router.get('/schools/:tenantId/users', c.users);
router.post('/schools/:tenantId/trial', c.extendTrial);
router.post('/schools/:tenantId/payments', c.recordPayment);
router.post('/schools/:tenantId/reminder', c.remind);
router.get('/plans', c.listPlans);
router.post('/plans/starters', c.addStarterPlans);
router.put('/plans/:key', c.savePlan);
router.get('/overdue', c.overdue);
router.get('/tickets', c.listTickets);
router.patch('/tickets/:id', c.updateTicket);
router.get('/announcements', c.listAnnouncements);
router.post('/announcements', c.announce);
router.get('/audit', c.listAudit);
router.get('/revenue', require('../controller/reports.controller').revenue);
router.put('/schools/:tenantId/gateway', require('../controller/school-tools.controller').saveGateway);

const b = require('../controller/billing.controller');
router.get('/bank-account', b.getPlatformBank);
router.put('/bank-account', b.savePlatformBank);
router.get('/transfers', b.listPlanTransfers);
router.post('/transfers/:id/:decision', b.reviewPlanTransfer);
module.exports = router;
