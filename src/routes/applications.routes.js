const express = require('express');
const { submitApplication, getApplicationStatus, getApplicationDetails, getAllApplications, getApplicationByEmail, presignDocument } = require('../controller/applications.controller');
const { rateLimit } = require('../middlewares/rate-limit');

const router = express.Router();
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const adminOnly = [isAuthenticated, requireRole('admin', 'superadmin', 'moderator')];

router.post('/documents/presign', rateLimit({ max: 30 }), presignDocument);

// POST /api/applications - Submit a new university application
router.post('/', submitApplication);

// GET /api/applications/email/:email - Get application by email (specific route - must come first to avoid conflicts)
router.get('/email/:email', ...adminOnly, getApplicationByEmail);

// GET /api/applications - Get all applications (with pagination and filters) - must come before /:applicationId routes
router.get('/', ...adminOnly, getAllApplications);

// GET /api/applications/:applicationId/status - Get application status
router.get('/:applicationId/status', getApplicationStatus);

// GET /api/applications/:applicationId - Get full application details (must come last)
router.get('/:applicationId', ...adminOnly, getApplicationDetails);

module.exports = router;
