const express = require('express');
const {
  createFaculty,
  getAllFaculties,
  getFacultyById,
  getFacultyByName,
  updateFaculty,
  deleteFaculty,
  getFacultyWithDepartments,
  seedFaculties
} = require('../controller/faculty.controller');

const router = express.Router();
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireTenant } = require('../middlewares/tenant');
const { requireActiveSubscription } = require('../middlewares/subscription');
const { requireSchoolType } = require('../middlewares/school-type');
const adminOnly = [isAuthenticated, requireRole('admin', 'superadmin')];

// POST /api/faculties/seed - Seed initial faculties (for setup)
router.post('/seed', ...adminOnly, requireTenant, requireActiveSubscription, requireSchoolType('higher_education'), seedFaculties);

// POST /api/faculties - Create a new faculty
router.post('/', ...adminOnly, createFaculty);

// GET /api/faculties - Get all faculties
router.get('/', getAllFaculties);

// GET /api/faculties/:facultyId/departments - Get faculty with its departments
// IMPORTANT: This must be BEFORE /:facultyId to avoid route conflicts
router.get('/:facultyId/departments', getFacultyWithDepartments);

// GET /api/faculties/name/:name - Get faculty by name
router.get('/name/:name', getFacultyByName);

// GET /api/faculties/:facultyId - Get faculty by ID
router.get('/:facultyId', getFacultyById);

// PUT /api/faculties/:facultyId - Update faculty
router.put('/:facultyId', ...adminOnly, updateFaculty);

// DELETE /api/faculties/:facultyId - Delete faculty
router.delete('/:facultyId', ...adminOnly, deleteFaculty);

module.exports = router;
