const test = require('node:test');
const assert = require('node:assert/strict');
const Student = require('../src/models/student.schema');
const { generateTemporaryPassword } = require('../src/services/admission-student-account');

test('admission credentials use an eight-character temporary password', () => {
  const password = generateTemporaryPassword();
  assert.equal(password.length, 8);
  assert.match(password, /^[A-HJ-NP-Za-km-z2-9]{8}$/);
});

test('student accounts default to no forced password change', () => {
  const student = new Student();
  assert.equal(student.mustChangePassword, false);
});
