const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeCurriculumCourse,
  CourseCurriculumError,
  highestCourseLevel
} = require('../src/services/course-curriculum');

const course = overrides => ({
  courseId: 'csc 101',
  name: 'Introduction to Computing',
  department: '507f1f77bcf86cd799439011',
  programme: '507f1f77bcf86cd799439012',
  creditUnits: '3',
  level: '100L',
  semester: '1',
  classification: 'core',
  prerequisites: ['gst 101'],
  ...overrides
});

test('curriculum normalization defaults to sample and canonicalizes course codes', () => {
  const normalized = normalizeCurriculumCourse(course());
  assert.equal(normalized.courseId, 'CSC 101');
  assert.equal(normalized.creditUnits, 3);
  assert.equal(normalized.semester, 1);
  assert.deepEqual(normalized.prerequisites, ['GST 101']);
  assert.equal(normalized.curriculumStatus, 'sample');
});

test('verified curriculum requires an authoritative source reference', () => {
  assert.throws(
    () => normalizeCurriculumCourse(course({ curriculumStatus: 'verified' })),
    error => error instanceof CourseCurriculumError && /source reference/i.test(error.message)
  );
});

test('curriculum rejects invalid semester values and self-prerequisites', () => {
  assert.throws(() => normalizeCurriculumCourse(course({ semester: '3' })), CourseCurriculumError);
  assert.throws(() => normalizeCurriculumCourse(course({ prerequisites: ['csc 101'] })), CourseCurriculumError);
  assert.throws(() => normalizeCurriculumCourse(null), CourseCurriculumError);
});

test('course levels follow the configured programme duration', () => {
  assert.equal(highestCourseLevel(8), 400);
  assert.equal(highestCourseLevel(10), 500);
  assert.equal(highestCourseLevel(12), 600);
});
