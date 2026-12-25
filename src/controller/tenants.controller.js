const Tenant = require('../models/tenant.schema');
const Subscription = require('../models/subscription.schema');
const Admin = require('../models/admin.schema');
const TenantMembership = require('../models/tenant-membership.schema');
const bcrypt = require('bcryptjs');
const Student = require('../models/student.schema');
const Staff = require('../models/staff.schema');
const Payment = require('../models/payment.schema');
const mongoose = require('mongoose');

const { getEmailService } = require('../emails/service');

const portalUrlFor = (slug) => {
  const base = String(process.env.FRONTEND_URL || 'https://myedvora.vercel.app').split(',')[0].trim().replace(/\/$/, '');
  return `${base}/?school=${encodeURIComponent(slug)}#/login`;
};

const mailSchool = async (tenant, subject, text) => {
  try {
    const url = portalUrlFor(tenant.slug);
    await getEmailService().sendEmail(tenant.contactEmail, subject, `<p>${text}</p><p>Your school portal: <a href="${url}">${url}</a></p>`);
  } catch (error) {
    console.error('School email error:', error.message);
  }
};

const slugify = (value) => value
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

const getPublicTenant = async (req, res) => {
  try {
    const tenant = await Tenant.findOne({
      slug: String(req.params.slug).toLowerCase().trim()
    }).select('name slug logoUrl address contactEmail contactPhone status settings customDomains');
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'School portal not found' });
    }
    res.status(200).json({
      success: true,
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        logoUrl: tenant.logoUrl,
        address: tenant.address,
        contactEmail: tenant.contactEmail,
        contactPhone: tenant.contactPhone,
        status: tenant.status,
        settings: tenant.settings,
        customDomains: tenant.customDomains
      }
    });
  } catch (error) {
    console.error('Public tenant fetch error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch school portal' });
  }
};

const registerTenant = async (req, res) => {
  try {
    const { name, contactEmail, contactPhone, address, logoUrl, requestedSlug, adminName, adminPassword, profile } = req.body;
    const wantsAdmin = Boolean(adminName || adminPassword);
    if (wantsAdmin && (!adminName || String(adminPassword || '').length < 8)) {
      return res.status(400).json({ success: false, message: 'Administrator name and a password of at least 8 characters are required' });
    }
    if (!name || !contactEmail) {
      return res.status(400).json({ success: false, message: 'School name and contact email are required' });
    }

    const slug = slugify(requestedSlug || name);
    if (!slug) {
      return res.status(400).json({ success: false, message: 'A valid school slug is required' });
    }

    const existing = await Tenant.findOne({ slug });
    if (existing) {
      return res.status(409).json({ success: false, message: 'That school identifier is already in use' });
    }

    const tenant = await Tenant.create({
      name,
      slug,
      contactEmail,
      contactPhone,
      address,
      logoUrl,
      profile,
      status: 'pending'
    });

    const trialEndsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await Subscription.create({
      tenant: tenant._id,
      plan: 'trial',
      status: 'trial',
      trialEndsAt,
      currentPeriodEndsAt: trialEndsAt
    });

    if (wantsAdmin) {
      try {
        const admin = await Admin.create({
          tenant: tenant._id, name: adminName, email: contactEmail,
          password: await bcrypt.hash(adminPassword, 12), role: 'admin'
        });
        await TenantMembership.create({ tenant: tenant._id, user: admin._id, userModel: 'Admin', role: 'school_admin', permissions: [] });
      } catch (error) {
        // Do not leave a half-registered school holding the identifier
        await Promise.all([Admin.deleteMany({ tenant: tenant._id }), Subscription.deleteMany({ tenant: tenant._id }), Tenant.deleteOne({ _id: tenant._id })]);
        throw error;
      }
    }

    await mailSchool(tenant, 'School registration received', 'Your registration is awaiting review. We will email you when it is approved.');

    res.status(201).json({
      success: true,
      message: 'School registration submitted for approval',
      portalUrl: portalUrlFor(tenant.slug),
      adminCreated: wantsAdmin,
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status
      }
    });
  } catch (error) {
    console.error('Tenant registration error:', error);
    if (error.code === 11000) {
      const fields = Object.keys(error.keyPattern || {}).join(', ') || 'unknown field';
      return res.status(409).json({ success: false, message: `A record with the same ${fields} already exists` });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.status(500).json({ success: false, message: 'Failed to register school' });
  }
};

const getPlatformStats = async (req, res) => {
  try {
    const group = (Model, field) => Model.aggregate([{ $group: { _id: `$${field}`, count: { $sum: 1 } } }]);
    const toObject = (rows) => Object.fromEntries(rows.map((row) => [row._id || 'unknown', row.count]));
    const now = new Date();
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const [schools, plans, subscriptionStatuses, students, staff, admins, pending, endingTrials, expiredTrials, revenue] = await Promise.all([
      group(Tenant, 'status'),
      group(Subscription, 'plan'),
      group(Subscription, 'status'),
      Student.countDocuments(),
      Staff.countDocuments(),
      Admin.countDocuments({ role: { $ne: 'superadmin' } }),
      Tenant.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(10).select('name contactEmail createdAt').lean(),
      Subscription.find({ status: 'trial', trialEndsAt: { $gt: now, $lte: soon } }).populate('tenant', 'name').limit(10).lean(),
      Subscription.find({ status: 'trial', trialEndsAt: { $lte: now } }).populate('tenant', 'name').limit(10).lean(),
      Payment.aggregate([
        { $match: { status: 'successful', $or: [{ paidAt: { $gte: monthAgo } }, { paidAt: null, createdAt: { $gte: monthAgo } }] } },
        { $group: { _id: '$currency', total: { $sum: '$amountMinor' } } }
      ])
    ]);
    res.status(200).json({
      success: true,
      schools: toObject(schools),
      plans: toObject(plans),
      subscriptionStatuses: toObject(subscriptionStatuses),
      totals: { students, staff, admins },
      pending,
      endingTrials,
      expiredTrials,
      revenue,
      generatedAt: now
    });
  } catch (error) {
    console.error('Platform stats error:', error);
    res.status(500).json({ success: false, message: 'Failed to load platform statistics' });
  }
};

const listTenants = async (req, res) => {
  try {
    const allowedStatuses = ['pending', 'active', 'suspended', 'deactivated'];
    const status = String(req.query.status || '').trim();
    if (status && status !== 'all' && !allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid school status filter' });
    }
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const limit = req.query.limit === undefined ? 25 : Number(req.query.limit);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1) {
      return res.status(400).json({ success: false, message: 'Page and limit must be positive whole numbers' });
    }
    const safeLimit = Math.min(limit, 100);
    const search = String(req.query.search || '').trim().slice(0, 100);
    const filter = {};
    if (status && status !== 'all') filter.status = status;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = new RegExp(escaped, 'i');
      filter.$or = [{ name: match }, { slug: match }, { contactEmail: match }];
    }
    const [tenants, total] = await Promise.all([
      Tenant.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * safeLimit).limit(safeLimit).lean(),
      Tenant.countDocuments(filter)
    ]);
    res.status(200).json({
      success: true,
      tenants,
      pagination: { page, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) }
    });
  } catch (error) {
    console.error('Tenant list error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch schools' });
  }
};

const getPlatformTenant = async (req, res) => {
  try {
    const { tenantId } = req.params;
    if (!mongoose.isValidObjectId(tenantId)) {
      return res.status(400).json({ success: false, message: 'Invalid school ID' });
    }
    const tenant = await Tenant.findById(tenantId).lean();
    if (!tenant) return res.status(404).json({ success: false, message: 'School not found' });

    const [subscription, students, staff, admins, memberships] = await Promise.all([
      Subscription.findOne({ tenant: tenant._id }).lean(),
      Student.countDocuments({ tenant: tenant._id }),
      Staff.countDocuments({ tenant: tenant._id }),
      Admin.countDocuments({ tenant: tenant._id, role: { $ne: 'superadmin' } }),
      TenantMembership.countDocuments({ tenant: tenant._id })
    ]);
    res.status(200).json({
      success: true,
      tenant,
      subscription,
      totals: { students, staff, admins, memberships }
    });
  } catch (error) {
    console.error('Platform school detail error:', error);
    res.status(500).json({ success: false, message: 'Failed to load school details' });
  }
};

const updateTenantStatus = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { status } = req.body || {};
    const allowed = ['pending', 'active', 'suspended', 'deactivated'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid tenant status' });
    }
    if (!mongoose.isValidObjectId(tenantId)) {
      return res.status(400).json({ success: false, message: 'Invalid school ID' });
    }

    const tenant = await Tenant.findByIdAndUpdate(
      tenantId,
      { status },
      { new: true, runValidators: true }
    );
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'School not found' });
    }

    if (status === 'active') {
      await mailSchool(tenant, 'Your school portal is active', 'Your school has been approved. Sign in as administrator to finish setting up.');
    }

    res.status(200).json({ success: true, tenant });
  } catch (error) {
    console.error('Tenant status error:', error);
    res.status(500).json({ success: false, message: 'Failed to update school status' });
  }
};

const provisionSchoolAdmin = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const body = req.body || {};
    const permissions = body.permissions === undefined ? [] : body.permissions;
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = body.password;

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || !password) {
      return res.status(400).json({
        success: false,
        message: 'A name, valid email, and password are required'
      });
    }
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters'
      });
    }
    if (!mongoose.isValidObjectId(tenantId)) {
      return res.status(400).json({ success: false, message: 'Invalid school ID' });
    }
    if (!Array.isArray(permissions) || permissions.some(permission => typeof permission !== 'string')) {
      return res.status(400).json({ success: false, message: 'Permissions must be an array of strings' });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'School not found' });
    }

    const existing = await Admin.findOne({ tenant: tenantId, email });
    if (existing) {
      return res.status(409).json({ success: false, message: 'An admin already exists with this email' });
    }

    const admin = await Admin.create({
      tenant: tenantId,
      name,
      email,
      password: await bcrypt.hash(password, 12),
      role: 'admin',
      isActive: true
    });

    await TenantMembership.create({
      tenant: tenantId,
      user: admin._id,
      userModel: 'Admin',
      role: 'school_admin',
      permissions
    });

    res.status(201).json({
      success: true,
      message: 'School administrator provisioned',
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role
      }
    });
  } catch (error) {
    console.error('School admin provisioning error:', error);
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'An account already exists with this email' });
    }
    res.status(500).json({ success: false, message: 'Failed to provision school administrator' });
  }
};

const getTenantSubscription = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.tenantId)) {
      return res.status(400).json({ success: false, message: 'Invalid school ID' });
    }
    const tenantExists = await Tenant.exists({ _id: req.params.tenantId });
    if (!tenantExists) return res.status(404).json({ success: false, message: 'School not found' });
    const subscription = await Subscription.findOne({ tenant: req.params.tenantId });
    res.status(200).json({ success: true, subscription });
  } catch (error) {
    console.error('Subscription fetch error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch subscription' });
  }
};

const updateTenantSubscription = async (req, res) => {
  try {
    const { tenantId } = req.params;
    if (!mongoose.isValidObjectId(tenantId)) {
      return res.status(400).json({ success: false, message: 'Invalid school ID' });
    }
    if (!await Tenant.exists({ _id: tenantId })) {
      return res.status(404).json({ success: false, message: 'School not found' });
    }
    const allowedPlans = ['trial', 'basic', 'standard', 'premium', 'enterprise'];
    const allowedStatuses = ['trial', 'active', 'past_due', 'cancelled', 'expired'];
    const { plan, status, limits, features, trialEndsAt, currentPeriodEndsAt } = req.body || {};

    if (plan && !allowedPlans.includes(plan)) {
      return res.status(400).json({ success: false, message: 'Invalid subscription plan' });
    }
    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid subscription status' });
    }

    const updates = {};
    if (plan) updates.plan = plan;
    if (status) updates.status = status;
    if (limits !== undefined) {
      const allowedLimits = ['students', 'staff', 'storageMb', 'courses'];
      if (!limits || typeof limits !== 'object' || Array.isArray(limits)) {
        return res.status(400).json({ success: false, message: 'Limits must be an object' });
      }
      for (const [key, value] of Object.entries(limits)) {
        const number = Number(value);
        if (!allowedLimits.includes(key) || !Number.isInteger(number) || number < 0) {
          return res.status(400).json({ success: false, message: `Invalid subscription limit: ${key}` });
        }
        updates[`limits.${key}`] = number;
      }
    }
    if (features !== undefined) {
      if (!Array.isArray(features) || features.some(feature => typeof feature !== 'string')) {
        return res.status(400).json({ success: false, message: 'Features must be an array of strings' });
      }
      updates.features = [...new Set(features.map(feature => feature.trim()).filter(Boolean))];
    }
    for (const [field, value] of [['trialEndsAt', trialEndsAt], ['currentPeriodEndsAt', currentPeriodEndsAt]]) {
      if (value === undefined) continue;
      if (value === null || value === '') {
        updates[field] = null;
        continue;
      }
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        return res.status(400).json({ success: false, message: `${field} must be a valid date or null` });
      }
      updates[field] = date;
    }
    if (!Object.keys(updates).length) {
      return res.status(400).json({ success: false, message: 'Provide at least one subscription field to update' });
    }

    const subscription = await Subscription.findOneAndUpdate(
      { tenant: tenantId },
      { $set: updates },
      { new: true, runValidators: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.status(200).json({ success: true, subscription });
  } catch (error) {
    console.error('Subscription update error:', error);
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.status(500).json({ success: false, message: 'Failed to update subscription' });
  }
};

const listTenantMemberships = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.tenantId)) {
      return res.status(400).json({ success: false, message: 'Invalid school ID' });
    }
    if (!await Tenant.exists({ _id: req.params.tenantId })) {
      return res.status(404).json({ success: false, message: 'School not found' });
    }
    const memberships = await TenantMembership.find({ tenant: req.params.tenantId })
      .populate('user', '-password')
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, memberships });
  } catch (error) {
    console.error('Membership list error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch memberships' });
  }
};

module.exports = {
  getPlatformStats,
  getPublicTenant,
  registerTenant,
  listTenants,
  getPlatformTenant,
  updateTenantStatus,
  provisionSchoolAdmin,
  getTenantSubscription,
  updateTenantSubscription,
  listTenantMemberships
};
