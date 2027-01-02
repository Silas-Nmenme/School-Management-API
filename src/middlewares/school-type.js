const Tenant = require('../models/tenant.schema');
const { normalizeSchoolType } = require('../services/school-type');

const requireSchoolType = (...allowedTypes) => async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.tenantId).select('profile.schoolType').lean();
    if (!tenant || !allowedTypes.includes(normalizeSchoolType(tenant.profile?.schoolType))) {
      return res.status(403).json({ success: false, message: 'This action is not available for the selected school type' });
    }
    next();
  } catch (error) {
    console.error('School-type check failed:', error);
    res.status(500).json({ success: false, message: 'Failed to verify school type' });
  }
};

module.exports = { requireSchoolType };
