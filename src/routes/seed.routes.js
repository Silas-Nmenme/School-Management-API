const express = require('express');
const Faculty = require('../models/faculty.schema.js');
const Department = require('../models/department.schema.js');
const { facultiesData, departmentsData } = require('../utils/seedData.js');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { tenantFilter } = require('../middlewares/tenant');

const adminOnly = [isAuthenticated, requireRole('admin', 'superadmin')];

const router = express.Router();

// Helper function to generate faculty ID
const generateFacultyId = async (req) => {
  const count = await Faculty.countDocuments(tenantFilter(req));
  return 'FAC' + String(count + 1).padStart(3, '0');
};

// Helper function to generate department ID
const generateDepartmentId = async (req) => {
  const count = await Department.countDocuments(tenantFilter(req));
  return 'DEPT' + String(count + 1).padStart(4, '0');
};

// POST /api/seed/all - Seed all faculties and departments
router.post('/all', ...adminOnly, async (req, res) => {
  try {
    console.log('Starting seed process...');
    
    // Seed faculties
    const createdFaculties = [];
    for (let i = 0; i < facultiesData.length; i++) {
      const { name, description, icon } = facultiesData[i];
      
      const existing = await Faculty.findOne(tenantFilter(req, { 
        name: { $regex: new RegExp(`^${name}$`, 'i') } 
      }));
      
      if (existing) {
        createdFaculties.push(existing);
        console.log(`Faculty "${name}" already exists, skipping...`);
        continue;
      }

      const facultyId = await generateFacultyId(req);
      const newFaculty = new Faculty({
        tenant: req.tenantId,
        facultyId,
        name,
        description: description || '',
        icon: icon || '',
        order: i + 1
      });

      const saved = await newFaculty.save();
      createdFaculties.push(saved);
      console.log(`Seeded faculty: ${saved.name}`);
    }

    // Seed departments
    const createdDepartments = [];
    for (let i = 0; i < departmentsData.length; i++) {
      const { name, facultyName, courses } = departmentsData[i];
      
      // Find faculty by name
      const faculty = await Faculty.findOne(tenantFilter(req, { 
        name: { $regex: new RegExp(`^${facultyName}$`, 'i') } 
      }));
      
      if (!faculty) {
        console.log(`Faculty "${facultyName}" not found for department "${name}", skipping...`);
        continue;
      }

      const existing = await Department.findOne(tenantFilter(req, { 
        name: { $regex: new RegExp(`^${name}$`, 'i') },
        faculty: faculty._id
      }));
      
      if (existing) {
        createdDepartments.push(existing);
        console.log(`Department "${name}" already exists, skipping...`);
        continue;
      }

      const departmentId = await generateDepartmentId(req);
      const newDepartment = new Department({
        tenant: req.tenantId,
        departmentId,
        name,
        description: '',
        faculty: faculty._id,
        courses: courses || [],
        order: i + 1
      });

      const saved = await newDepartment.save();
      await saved.populate('faculty', 'name facultyId');
      createdDepartments.push(saved);
      console.log(`Seeded department: ${saved.name} in ${faculty.name}`);
    }

    res.status(201).json({
      message: 'Seed completed successfully',
      summary: {
        totalFaculties: createdFaculties.length,
        totalDepartments: createdDepartments.length
      },
      faculties: createdFaculties,
      departments: createdDepartments
    });

  } catch (error) {
    console.error('Error seeding data:', error);
    res.status(500).json({ message: 'Internal server error', error: error.message });
  }
});

// POST /api/seed/faculties - Seed only faculties
router.post('/faculties', ...adminOnly, async (req, res) => {
  try {
    const createdFaculties = [];
    
    for (let i = 0; i < facultiesData.length; i++) {
      const { name, description, icon } = facultiesData[i];
      
      const existing = await Faculty.findOne(tenantFilter(req, { 
        name: { $regex: new RegExp(`^${name}$`, 'i') } 
      }));
      
      if (existing) {
        createdFaculties.push(existing);
        continue;
      }

      const facultyId = await generateFacultyId(req);
      const newFaculty = new Faculty({
        tenant: req.tenantId,
        facultyId,
        name,
        description: description || '',
        icon: icon || '',
        order: i + 1
      });

      const saved = await newFaculty.save();
      createdFaculties.push(saved);
    }

    res.status(201).json({
      message: 'Faculties seeded successfully',
      totalFaculties: createdFaculties.length,
      faculties: createdFaculties
    });

  } catch (error) {
    console.error('Error seeding faculties:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// POST /api/seed/departments - Seed only departments
router.post('/departments', ...adminOnly, async (req, res) => {
  try {
    const createdDepartments = [];
    
    for (let i = 0; i < departmentsData.length; i++) {
      const { name, facultyName, courses } = departmentsData[i];
      
      const faculty = await Faculty.findOne(tenantFilter(req, { 
        name: { $regex: new RegExp(`^${facultyName}$`, 'i') } 
      }));
      
      if (!faculty) {
        continue;
      }

      const existing = await Department.findOne(tenantFilter(req, { 
        name: { $regex: new RegExp(`^${name}$`, 'i') },
        faculty: faculty._id
      }));
      
      if (existing) {
        createdDepartments.push(existing);
        continue;
      }

      const departmentId = await generateDepartmentId(req);
      const newDepartment = new Department({
        tenant: req.tenantId,
        departmentId,
        name,
        description: '',
        faculty: faculty._id,
        courses: courses || [],
        order: i + 1
      });

      const saved = await newDepartment.save();
      await saved.populate('faculty', 'name facultyId');
      createdDepartments.push(saved);
    }

    res.status(201).json({
      message: 'Departments seeded successfully',
      totalDepartments: createdDepartments.length,
      departments: createdDepartments
    });

  } catch (error) {
    console.error('Error seeding departments:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;
