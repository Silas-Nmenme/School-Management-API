const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { registerTenant, listTenants, updateTenantStatus } = require('../controller/tenants.controller');

const router = express.Router();

router.post('/register', registerTenant);
router.get(
  '/platform',
  isAuthenticated,
  requireRole('superadmin'),
  listTenants
);
router.patch(
  '/platform/:tenantId/status',
  isAuthenticated,
  requireRole('superadmin'),
  updateTenantStatus
);

module.exports = router;
