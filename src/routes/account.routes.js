const router = require('express').Router();
const { rateLimit } = require('../middlewares/rate-limit');
const c = require('../controller/account.controller');

router.post('/forgot-password', rateLimit({ max: 5 }), c.requestCode);
router.post('/reset-password', rateLimit({ max: 10 }), c.resetPassword);
module.exports = router;
