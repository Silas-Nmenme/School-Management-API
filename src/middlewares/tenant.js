const Tenant = require('../models/tenant.schema');
const schoolContext = require('../utils/school-context');

const tenantFilter = (req, filter = {}) => {
  if (!req.tenantId) {
    return { ...filter };
  }
  return { ...filter, tenant: req.tenantId };
};

const extractTenantSlug = (req) => {
  const headerSlug = req.get('X-Tenant-Slug');
  if (headerSlug) {
    return headerSlug.toLowerCase().trim();
  }

  const hostname = (req.hostname || '').toLowerCase();
  const baseDomain = (process.env.BASE_DOMAIN || '').toLowerCase();
  if (baseDomain && hostname.endsWith(`.${baseDomain}`)) {
    return hostname.slice(0, -(baseDomain.length + 1)).split('.')[0];
  }

  if (process.env.DEFAULT_TENANT_SLUG) {
    return process.env.DEFAULT_TENANT_SLUG.toLowerCase().trim();
  }

  return null;
};

const resolveTenant = async (req, res, next) => {
  // Registration, status lookup and platform routes must work for schools that are not active yet
  if (req.path.startsWith('/api/tenants') || req.path === '/api/health' || req.path.startsWith('/api/platform/')) return next();
  try {
    const slug = extractTenantSlug(req);
    if (!slug) {
      return next();
    }

    const tenant = await Tenant.findOne({ slug });
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'School portal not found' });
    }
    if (tenant.status !== 'active' && req.path !== '/api/admin/login') {
      return res.status(403).json({ success: false, message: 'School portal is not active' });
    }

    req.tenant = tenant;
    req.tenantId = tenant._id;
    schoolContext.run(tenant, () => next());
  } catch (error) {
    console.error('Tenant resolution error:', error);
    res.status(500).json({ success: false, message: 'Failed to resolve school portal' });
  }
};

const requireTenant = (req, res, next) => {
  if (!req.tenant || !req.tenantId) {
    return res.status(400).json({
      success: false,
      message: 'A tenant slug or subdomain is required'
    });
  }
  next();
};

module.exports = { resolveTenant, requireTenant, extractTenantSlug, tenantFilter };
