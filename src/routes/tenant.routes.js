const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const {
  getPublicTenant,
  registerTenant,
  listTenants,
  getPlatformStats,
  updateTenantStatus,
  provisionSchoolAdmin,
  getTenantSubscription,
  updateTenantSubscription,
  listTenantMemberships
} = require('../controller/tenants.controller');

const router = express.Router();

router.post('/register', registerTenant);
router.get(
  '/platform',
  isAuthenticated,
  requireRole('superadmin'),
  listTenants
);
router.get('/platform/stats', isAuthenticated, requireRole('superadmin'), getPlatformStats);
router.patch(
  '/platform/:tenantId/status',
  isAuthenticated,
  requireRole('superadmin'),
  updateTenantStatus
);
router.post(
  '/platform/:tenantId/admin',
  isAuthenticated,
  requireRole('superadmin'),
  provisionSchoolAdmin
);
router.get(
  '/platform/:tenantId/subscription',
  isAuthenticated,
  requireRole('superadmin'),
  getTenantSubscription
);
router.patch(
  '/platform/:tenantId/subscription',
  isAuthenticated,
  requireRole('superadmin'),
  updateTenantSubscription
);
router.get(
  '/platform/:tenantId/memberships',
  isAuthenticated,
  requireRole('superadmin'),
  listTenantMemberships
);

router.get('/:slug', getPublicTenant);

module.exports = router;
