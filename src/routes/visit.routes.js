const express = require('express');
const router = express.Router();
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const adminOnly = [isAuthenticated, requireRole('admin', 'superadmin', 'moderator')];
const {
    createVisit,
    getAllVisits,
    getVisitById,
    updateVisitStatus,
    deleteVisit,
    getVisitStats
} = require('../controller/visit.controller');

// Public routes
// POST /api/visits - Create a new visit request
router.post('/', createVisit);

// Admin routes (assuming you have admin middleware)
// GET /api/visits - Get all visit requests
router.get('/', ...adminOnly, getAllVisits);

// GET /api/visits/stats - Get visit statistics
router.get('/stats', ...adminOnly, getVisitStats);

// GET /api/visits/:id - Get visit by ID
router.get('/:id', ...adminOnly, getVisitById);

// PUT /api/visits/:id/status - Update visit status
router.put('/:id/status', ...adminOnly, updateVisitStatus);

// DELETE /api/visits/:id - Delete visit request
router.delete('/:id', ...adminOnly, deleteVisit);

module.exports = router;
