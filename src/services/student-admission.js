const Application = require('../models/application.schema');
const { tenantFilter } = require('../middlewares/tenant');

const findAcceptedAdmission = (req, email) => Application.findOne(
  tenantFilter(req, { email, status: 'Accepted' })
)
  .select('studentId facultyId departmentId facultyName departmentName course')
  .populate('facultyId', 'name facultyId')
  .populate('departmentId', 'name departmentId')
  .lean();

module.exports = { findAcceptedAdmission };
