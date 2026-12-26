const express = require('express');
const { requireSuperAdmin } = require('../middlewares/superadmin');
const { legacyStatus } = require('../controller/platform.controller');
const {
  getPublicTenant,
  registerTenant,
  listTenants,
  getPlatformTenant,
  getPlatformStats,
  provisionSchoolAdmin,
  getTenantSubscription,
  updateTenantSubscription,
  listTenantMemberships
} = require('../controller/tenants.controller');

const router = express.Router();

router.post('/register', registerTenant);
router.get(
  '/platform',
  requireSuperAdmin,
  listTenants
);
router.get('/platform/stats', requireSuperAdmin, getPlatformStats);
router.get(
  '/platform/:tenantId',
  requireSuperAdmin,
  getPlatformTenant
);
router.patch(
  '/platform/:tenantId/status',
  requireSuperAdmin,
  legacyStatus
);
router.post(
  '/platform/:tenantId/admin',
  requireSuperAdmin,
  provisionSchoolAdmin
);
router.get(
  '/platform/:tenantId/subscription',
  requireSuperAdmin,
  getTenantSubscription
);
router.patch(
  '/platform/:tenantId/subscription',
  requireSuperAdmin,
  updateTenantSubscription
);
router.get(
  '/platform/:tenantId/memberships',
  requireSuperAdmin,
  listTenantMemberships
);

router.get('/:slug', getPublicTenant);

module.exports = router;
