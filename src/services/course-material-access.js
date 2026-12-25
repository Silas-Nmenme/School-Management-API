const CourseRegistration = require('../models/course-registration.schema');
const { tenantFilter } = require('../middlewares/tenant');

const studentCourseMaterialFilter = async (req) => {
  const registrations = await CourseRegistration.find(tenantFilter(req, {
    student: req.auth.id,
    status: 'registered'
  })).select('offering').lean();

  const visibility = [{ visibility: 'public' }];
  if (registrations.length) {
    visibility.push({
      visibility: 'enrolled',
      offering: { $in: registrations.map(registration => registration.offering) }
    });
  }

  return { $or: visibility };
};

module.exports = { studentCourseMaterialFilter };
