const router = require('express').Router();
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireTenant } = require('../middlewares/tenant');
const { rateLimit } = require('../middlewares/rate-limit');
const deletion = require('../controller/tenant-deletion.controller');

const schoolAdmin = [isAuthenticated, requireRole('admin'), requireTenant];
router.get('/request', ...schoolAdmin, deletion.tenantRequestStatus);
router.post('/request/otp', ...schoolAdmin, rateLimit({ max: 5 }), deletion.tenantRequestOtp);
router.post('/request/verify', ...schoolAdmin, rateLimit({ max: 5 }), deletion.tenantVerifyOtp);
router.post('/request', ...schoolAdmin, rateLimit({ max: 5 }), deletion.tenantSubmitRequest);

module.exports = router;
