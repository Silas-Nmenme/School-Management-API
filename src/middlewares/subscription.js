const Subscription = require('../models/subscription.schema');
const Student = require('../models/student.schema');
const Staff = require('../models/staff.schema');
const Course = require('../models/course.schema');
const { Plan } = require('../models/platform.schema');
const { ENTITLEMENTS_VERSION, featuresForPlan, limitsForPlan } = require('../services/plan-entitlements');

const requireActiveSubscription = async (req, res, next) => {
  if (!req.tenantId) {
    return next();
  }

  try {
    const subscription = await Subscription.findOne({ tenant: req.tenantId });
    if (!subscription) {
      return res.status(402).json({
        success: false,
        message: 'No subscription is configured for this school'
      });
    }

    const now = Date.now();
    let allowed = false;

    if (subscription.status === 'active') {
      allowed = !subscription.currentPeriodEndsAt || subscription.currentPeriodEndsAt.getTime() >= now;
    } else if (subscription.status === 'trial') {
      allowed = !subscription.trialEndsAt || subscription.trialEndsAt.getTime() >= now;
    }

    if (!allowed) {
      subscription.status = 'expired';
      await subscription.save();
      return res.status(402).json({
        success: false,
        message: 'Subscription expired. Please renew to continue'
      });
    }

    if ((subscription.entitlementsVersion || 0) < ENTITLEMENTS_VERSION) {
      const plan = await Plan.findOne({ key: subscription.plan }).lean();
      const limits = limitsForPlan(plan || { key: subscription.plan });
      subscription.features = featuresForPlan(subscription.plan);
      const currentLimits = subscription.limits?.toObject?.() || subscription.limits || {};
      subscription.limits = { ...currentLimits, ...limits };
      subscription.entitlementsVersion = ENTITLEMENTS_VERSION;
      await subscription.save();
    }

    req.subscription = subscription;
    next();
  } catch (error) {
    console.error('Subscription check error:', error);
    res.status(500).json({ success: false, message: 'Failed to verify subscription' });
  }
};

const requireFeature = (feature) => (req, res, next) => {
  if (!req.subscription || req.subscription.features?.includes(feature)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: `The current subscription plan does not include ${feature}`
  });
};

const requireResourceLimit = (resource) => async (req, res, next) => {
  if (!req.tenantId) {
    return next();
  }

  const subscription = req.subscription;
  if (!subscription) {
    return res.status(402).json({ success: false, message: 'Subscription verification required' });
  }

  const limit = subscription.limits?.[resource];
  if (limit == null) {
    return next();
  }

  try {
    let current = 0;
    if (resource === 'students') current = await Student.countDocuments({ tenant: req.tenantId });
    if (resource === 'staff') current = await Staff.countDocuments({ tenant: req.tenantId });
    if (resource === 'courses') current = await Course.countDocuments({ tenant: req.tenantId, seeded: { $ne: true } });

    if (current >= limit) {
      return res.status(403).json({
        success: false,
        message: `${resource} limit reached for the current subscription plan`
      });
    }
    next();
  } catch (error) {
    console.error('Subscription limit check error:', error);
    res.status(500).json({ success: false, message: 'Failed to verify subscription limit' });
  }
};

module.exports = { requireActiveSubscription, requireFeature, requireResourceLimit };
