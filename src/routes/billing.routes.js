// A school's subscription billing. Deliberately open to lapsed schools so they can renew.
const router = require('express').Router();
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireTenant } = require('../middlewares/tenant');
const b = require('../controller/billing.controller');

router.use(isAuthenticated, requireRole('admin'), requireTenant);
router.get('/', b.myBilling);
router.post('/transfers', b.submitPlanTransfer);
module.exports = router;
