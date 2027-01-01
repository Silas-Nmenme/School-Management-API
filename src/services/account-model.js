const modelFor = (role) => {
  if (role === 'student') return require('../models/student.schema');
  if (role === 'admin' || role === 'superadmin') return require('../models/admin.schema');
  return require('../models/staff.schema');
};
module.exports = { modelFor };
