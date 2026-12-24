const express = require('express');
const { submitSupportRequest } = require('../controller/students.controller.js');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth.js');
const router = express.Router();

// POST /api/support/request - Submit support request
router.post('/request', isAuthenticated, requireRole('student'), submitSupportRequest);

module.exports = router;
