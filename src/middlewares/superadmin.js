const Admin = require('../models/admin.schema');
const { isAuthenticated } = require('./isAuth');

// The token alone is not enough: the account must still exist, be active and belong to no school.
const checkAccount = async (req, res, next) => {
  try {
    const { role, tenantId, id } = req.auth || {};
    const admin = role === 'superadmin' && !tenantId
      && await Admin.findOne({ _id: id, role: 'superadmin', tenant: null, isActive: { $ne: false } }).select('email name');
    if (!admin) return res.status(403).json({ success: false, message: 'Super administrator access required' });
    req.superAdmin = admin;
    next();
  } catch (error) {
    console.error('Super admin check failed:', error.message);
    res.status(403).json({ success: false, message: 'Super administrator access required' });
  }
};

module.exports = { requireSuperAdmin: [isAuthenticated, checkAccount] };
