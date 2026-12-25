const Department = require('../models/department.schema');
const Programme = require('../models/programme.schema');
const mongoose = require('mongoose');
const Course = require('../models/course.schema');
const { tenantFilter } = require('../middlewares/tenant');

const levels = ['100L', '200L', '300L', '400L', '500L', '600L'];
const curriculumFields = [
  'courseId',
  'name',
  'description',
  'department',
  'programme',
  'creditUnits',
  'level',
  'semester',
  'classification',
  'prerequisites',
  'curriculumStatus',
  'sourceReference'
];

const highestCourseLevel = durationSemesters => Math.ceil(Number(durationSemesters) / 2) * 100;

class CourseCurriculumError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const normalizeCurriculumCourse = (input, existing = null) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new CourseCurriculumError('Each course must be a JSON object');
  }

  const data = {};
  for (const field of curriculumFields) {
    if (Object.prototype.hasOwnProperty.call(input, field)) data[field] = input[field];
    else if (existing && existing[field] !== undefined) data[field] = existing[field];
  }

  if (!data.courseId || !String(data.courseId).trim()) {
    throw new CourseCurriculumError('Course code is required');
  }
  if (!data.name || !String(data.name).trim()) {
    throw new CourseCurriculumError('Course title is required');
  }
  if (!data.department) {
    throw new CourseCurriculumError('Department is required');
  }
  if (!data.programme) {
    throw new CourseCurriculumError('Programme is required so course levels can be checked against programme duration');
  }
  if (Object.prototype.hasOwnProperty.call(input, 'prerequisites') && !Array.isArray(input.prerequisites)) {
    throw new CourseCurriculumError('Prerequisites must be an array of course codes');
  }

  data.courseId = String(data.courseId).trim().toUpperCase();
  data.name = String(data.name).trim();
  data.description = String(data.description || '').trim();
  data.level = String(data.level || '');
  data.semester = Number(data.semester);
  data.creditUnits = Number(data.creditUnits);
  data.classification = String(data.classification || '');
  data.curriculumStatus = data.curriculumStatus || 'sample';
  data.sourceReference = String(data.sourceReference || '').trim();
  data.prerequisites = Array.isArray(data.prerequisites)
    ? [...new Set(data.prerequisites.map(code => String(code).trim().toUpperCase()).filter(Boolean))]
    : [];

  if (!levels.includes(data.level)) {
    throw new CourseCurriculumError('Level must be between 100L and 600L');
  }
  if (!Number.isInteger(data.semester) || ![1, 2].includes(data.semester)) {
    throw new CourseCurriculumError('Semester must be 1 or 2');
  }
  if (!Number.isInteger(data.creditUnits) || data.creditUnits < 1) {
    throw new CourseCurriculumError('Credit units must be a positive whole number');
  }
  if (!['core', 'elective'].includes(data.classification)) {
    throw new CourseCurriculumError('Classification must be core or elective');
  }
  if (!['sample', 'verified'].includes(data.curriculumStatus)) {
    throw new CourseCurriculumError('Curriculum status must be sample or verified');
  }
  if (data.curriculumStatus === 'verified' && !data.sourceReference) {
    throw new CourseCurriculumError('A source reference is required for verified courses');
  }
  if (data.prerequisites.includes(data.courseId)) {
    throw new CourseCurriculumError('A course cannot be its own prerequisite');
  }

  return data;
};

const validateCurriculumReferences = async (req, data) => {
  if (!mongoose.isValidObjectId(data.department)) {
    throw new CourseCurriculumError('A valid department is required');
  }
  const department = await Department.findOne(tenantFilter(req, { _id: data.department, isActive: true }));
  if (!department) throw new CourseCurriculumError('Active department not found', 404);

  if (!mongoose.isValidObjectId(data.programme)) {
    throw new CourseCurriculumError('A valid programme is required');
  }
  const programme = await Programme.findOne(tenantFilter(req, { _id: data.programme, isActive: true }));
  if (!programme) throw new CourseCurriculumError('Active programme not found', 404);
  if (String(programme.department) !== String(department._id)) {
    throw new CourseCurriculumError('Programme does not belong to the selected department');
  }

  const courseYear = Number(data.level.slice(0, -1)) / 100;
  if (courseYear * 100 > highestCourseLevel(programme.durationSemesters)) {
    throw new CourseCurriculumError(
      `${programme.name} is ${programme.durationSemesters} semesters long and does not include ${data.level}`
    );
  }
};

const validatePrerequisiteCourses = async (req, data, importedCourses = []) => {
  for (const prerequisite of data.prerequisites) {
    const existing = await Course.findOne(tenantFilter(req, { courseId: prerequisite }));
    if (existing) {
      if (!existing.isActive || String(existing.department) !== String(data.department)) {
        throw new CourseCurriculumError(`Prerequisite ${prerequisite} is not an active course in this department`);
      }
      continue;
    }

    const imported = importedCourses.find(course => course.courseId === prerequisite);
    if (imported) {
      if (String(imported.department) !== String(data.department)) {
        throw new CourseCurriculumError(`Prerequisite ${prerequisite} belongs to a different department`);
      }
      continue;
    }
    throw new CourseCurriculumError(`Prerequisite ${prerequisite} is not an active course in this department`);
  }
};

module.exports = {
  levels,
  highestCourseLevel,
  CourseCurriculumError,
  normalizeCurriculumCourse,
  validateCurriculumReferences,
  validatePrerequisiteCourses
};
