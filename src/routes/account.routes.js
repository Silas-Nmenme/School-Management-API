const router = require('express').Router();
const { rateLimit } = require('../middlewares/rate-limit');
const c = require('../controller/account.controller');

router.post('/forgot-password', rateLimit({ max: 5 }), c.requestCode);
router.post('/reset-password', rateLimit({ max: 10 }), c.resetPassword);
const { isAuthenticated } = require('../middlewares/isAuth');
const s = require('../controller/security.controller');
router.post('/verify-2fa', rateLimit({ max: 10 }), s.verifyTwoFactor);
router.get('/security', isAuthenticated, s.getSecurity);
router.put('/security', rateLimit({ max: 10 }), isAuthenticated, s.saveSecurity);
router.post('/sign-out-everywhere', isAuthenticated, s.signOutEverywhere);
module.exports = router;
