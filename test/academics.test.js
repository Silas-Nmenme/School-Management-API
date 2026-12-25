const test = require('node:test');
const assert = require('node:assert/strict');

const AcademicSession = require('../src/models/academic-session.schema');
const Semester = require('../src/models/semester.schema');
const Programme = require('../src/models/programme.schema');
const CourseOffering = require('../src/models/course-offering.schema');
const CourseRegistration = require('../src/models/course-registration.schema');
const { programmeMatchesAdmission } = require('../src/services/academic-eligibility');

test('academic session code is unique per tenant', () => {
  const index = AcademicSession.schema.indexes()
    .find(([fields]) => fields.tenant === 1 && fields.code === 1);
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('semester code is unique per tenant and session', () => {
  const index = Semester.schema.indexes()
    .find(([fields]) =>
      fields.tenant === 1 &&
      fields.academicSession === 1 &&
      fields.code === 1
    );
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('programme code is unique per tenant', () => {
  const index = Programme.schema.indexes()
    .find(([fields]) => fields.tenant === 1 && fields.code === 1);
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('course offering is unique per tenant academic context', () => {
  const index = CourseOffering.schema.indexes()
    .find(([fields]) =>
      fields.tenant === 1 &&
      fields.course === 1 &&
      fields.programme === 1 &&
      fields.academicSession === 1 &&
      fields.semester === 1
    );
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('course registration prevents duplicate tenant student offering registration', () => {
  const index = CourseRegistration.schema.indexes()
    .find(([fields]) =>
      fields.tenant === 1 &&
      fields.student === 1 &&
      fields.offering === 1
    );
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('students can only match the department linked to their accepted admission', () => {
  const admission = { departmentId: { _id: 'department-1' } };
  assert.equal(programmeMatchesAdmission({ department: 'department-1' }, admission), true);
  assert.equal(programmeMatchesAdmission({ department: 'department-2' }, admission), false);
  assert.equal(programmeMatchesAdmission({ department: null }, admission), false);
});
