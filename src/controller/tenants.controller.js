const Tenant = require('../models/tenant.schema');
const Subscription = require('../models/subscription.schema');

const slugify = (value) => value
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g);

const registerTenant = async (req, res) => {
  try {
    const { name, contactEmail, contactPhone, address, logoUrl, requestedSlug } = req.body;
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

    res.status(201).json({
      success: true,
      message: 'School registration submitted for approval',
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status
      }
    });
  } catch (error) {
    console.error('Tenant registration error:', error);
    res.status(500).json({ success: false, message: 'Failed to register school' });
  }
};

const listTenants = async (req, res) => {
  try {
    const tenants = await Tenant.find().sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, tenants });
  } catch (error) {
    console.error('Tenant list error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch schools' });
  }
};

const updateTenantStatus = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { status } = req.body;
    const allowed = ['pending', 'active', 'suspended', 'deactivated'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid tenant status' });
    }

    const tenant = await Tenant.findByIdAndUpdate(
      tenantId,
      { status },
      { new: true, runValidators: true }
    );
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'School not found' });
    }

    res.status(200).json({ success: true, tenant });
  } catch (error) {
    console.error('Tenant status error:', error);
    res.status(500).json({ success: false, message: 'Failed to update school status' });
  }
};

module.exports = { registerTenant, listTenants, updateTenantStatus };
