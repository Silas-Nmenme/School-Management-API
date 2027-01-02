const express = require('express');
const Faculty = require('../models/faculty.schema.js');
const Department = require('../models/department.schema.js');
const Course = require('../models/course.schema.js');
const { facultiesData, departmentsData } = require('../utils/seedData.js');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { tenantFilter, requireTenant } = require('../middlewares/tenant');
const nextSequentialId = require('../utils/next-sequential-id');
const { requireActiveSubscription } = require('../middlewares/subscription');
const { requireSchoolType } = require('../middlewares/school-type');
const {
  CourseCurriculumError,
  normalizeCurriculumCourse,
  validateCurriculumReferences,
  validatePrerequisiteCourses
} = require('../services/course-curriculum');

const adminOnly = [isAuthenticated, requireRole('admin', 'superadmin')];

const router = express.Router();

const generateFacultyId = async (req) => {
  const ids = await Faculty.distinct('facultyId', tenantFilter(req));
  return nextSequentialId(ids, 'FAC', 3);
};

const generateDepartmentId = async (req) => {
  const ids = await Department.distinct('departmentId', tenantFilter(req));
  return nextSequentialId(ids, 'DEPT', 4);
};

// POST /api/seed/all - Seed all faculties and departments
router.post('/all', ...adminOnly, requireTenant, requireActiveSubscription, requireSchoolType('higher_education'), async (req, res) => {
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
router.post('/faculties', ...adminOnly, requireTenant, requireActiveSubscription, requireSchoolType('higher_education'), async (req, res) => {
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
router.post('/departments', ...adminOnly, requireTenant, requireActiveSubscription, requireSchoolType('higher_education'), async (req, res) => {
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

// POST /api/seed/courses - Import supplied curriculum courses without overwriting edits
router.post('/courses', ...adminOnly, requireTenant, requireActiveSubscription, requireSchoolType('higher_education'), async (req, res) => {
  try {
    if (!Array.isArray(req.body?.courses) || req.body.courses.length === 0) {
      return res.status(400).json({ message: 'Provide a non-empty courses array' });
    }

    const prepared = [];
    const seenCodes = new Set();
    for (const input of req.body.courses) {
      const course = normalizeCurriculumCourse(input);
      if (seenCodes.has(course.courseId)) {
        return res.status(400).json({ message: `Course code ${course.courseId} occurs more than once in this import` });
      }
      seenCodes.add(course.courseId);
      await validateCurriculumReferences(req, course);
      const existing = await Course.findOne(tenantFilter(req, { courseId: course.courseId }));
      if (existing && (!existing.department || !existing.programme)) {
        return res.status(409).json({
          message: `Course code ${course.courseId} is already used by a legacy course; resolve that record before importing it`
        });
      }
      if (existing && (
        String(existing.department) !== String(course.department) ||
        String(existing.programme) !== String(course.programme)
      )) {
        return res.status(409).json({
          message: `Course code ${course.courseId} is already assigned to a different department or programme`
        });
      }
      prepared.push(course);
    }
    for (const course of prepared) {
      await validatePrerequisiteCourses(req, course, prepared);
    }

    const limit = req.subscription?.limits?.courses;
    if (req.tenantId && limit != null) {
      const existingCount = await Course.countDocuments(tenantFilter(req));
      const existingRecords = await Promise.all(prepared.map(course =>
        Course.exists(tenantFilter(req, { courseId: course.courseId }))
      ));
      const newCount = existingRecords.filter(exists => !exists).length;
      if (existingCount + newCount > limit) {
        return res.status(403).json({
          message: `Import would exceed this school's course limit (${limit})`
        });
      }
    }

    let created = 0;
    let skipped = 0;
    for (const course of prepared) {
      const filter = tenantFilter(req, { courseId: course.courseId });
      if (await Course.exists(filter)) {
        skipped += 1;
        continue;
      }
      try {
        await Course.create({
          ...course,
          tenant: req.tenantId,
          isActive: true
        });
        created += 1;
      } catch (error) {
        if (error.code === 11000) {
          skipped += 1;
          continue;
        }
        throw error;
      }
    }

    return res.status(200).json({
      message: 'Curriculum import completed. Existing courses were left unchanged.',
      created,
      skipped
    });
  } catch (error) {
    console.error('Error importing curriculum courses:', error);
    if (error instanceof CourseCurriculumError || error.statusCode) {
      return res.status(error.statusCode || 400).json({ message: error.message });
    }
    return res.status(500).json({ message: 'Failed to import curriculum courses' });
  }
});

module.exports = router;
