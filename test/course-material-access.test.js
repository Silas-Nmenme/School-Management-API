const test = require('node:test');
const assert = require('node:assert/strict');

const CourseRegistration = require('../src/models/course-registration.schema');
const { studentCourseMaterialFilter } = require('../src/services/course-material-access');

test('student material access includes public materials and registered offerings only', async () => {
  const originalFind = CourseRegistration.find;
  let registrationQuery;
  CourseRegistration.find = query => {
    registrationQuery = query;
    return {
      select: () => ({
        lean: async () => [{ offering: 'offering-1' }]
      })
    };
  };

  try {
    const filter = await studentCourseMaterialFilter({
      tenantId: 'tenant-1',
      auth: { id: 'student-1' }
    });
    assert.deepEqual(registrationQuery, {
      tenant: 'tenant-1',
      student: 'student-1',
      status: 'registered'
    });
    assert.deepEqual(filter, {
      $or: [
        { visibility: 'public' },
        { visibility: 'enrolled', offering: { $in: ['offering-1'] } }
      ]
    });
  } finally {
    CourseRegistration.find = originalFind;
  }
});

test('student with no registered offerings only receives public materials', async () => {
  const originalFind = CourseRegistration.find;
  CourseRegistration.find = () => ({
    select: () => ({
      lean: async () => []
    })
  });

  try {
    const filter = await studentCourseMaterialFilter({
      tenantId: 'tenant-1',
      auth: { id: 'student-1' }
    });
    assert.deepEqual(filter, { $or: [{ visibility: 'public' }] });
  } finally {
    CourseRegistration.find = originalFind;
  }
});
