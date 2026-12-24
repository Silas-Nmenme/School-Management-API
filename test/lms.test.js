const test = require('node:test');
const assert = require('node:assert/strict');

const Attendance = require('../src/models/attendance.schema');
const Assignment = require('../src/models/assignment.schema');
const AssignmentSubmission = require('../src/models/assignment-submission.schema');
const CourseMaterial = require('../src/models/course-material.schema');

test('attendance is unique per tenant offering student and date', () => {
  const index = Attendance.schema.indexes()
    .find(([fields]) =>
      fields.tenant === 1 &&
      fields.offering === 1 &&
      fields.student === 1 &&
      fields.date === 1
    );
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('assignment is tenant and offering scoped', () => {
  const index = Assignment.schema.indexes()
    .find(([fields]) => fields.tenant === 1 && fields.offering === 1);
  assert.ok(index);
});

test('assignment submission is unique per tenant assignment and student', () => {
  const index = AssignmentSubmission.schema.indexes()
    .find(([fields]) =>
      fields.tenant === 1 &&
      fields.assignment === 1 &&
      fields.student === 1
    );
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('course materials are tenant and offering scoped', () => {
  const index = CourseMaterial.schema.indexes()
    .find(([fields]) => fields.tenant === 1 && fields.offering === 1);
  assert.ok(index);
});
