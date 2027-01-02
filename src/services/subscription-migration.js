const Subscription = require('../models/subscription.schema');
const { Plan } = require('../models/platform.schema');
const { planAccess } = require('./platform.service');
const { ENTITLEMENTS_VERSION } = require('./plan-entitlements');

const synchronizeExistingSubscriptions = async () => {
  const plans = await Plan.find().lean();
  const configurations = new Map(plans.map((plan) => [plan.key, plan]));
  for (const key of ['trial', 'basic', 'standard', 'premium', 'enterprise']) {
    await Subscription.updateMany(
      {
        plan: key,
        $or: [
          { entitlementsVersion: { $lt: ENTITLEMENTS_VERSION } },
          { entitlementsVersion: { $exists: false } }
        ]
      },
      planAccess(configurations.get(key) || { key })
    );
  }
};

module.exports = { synchronizeExistingSubscriptions };
