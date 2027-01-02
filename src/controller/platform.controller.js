const mongoose = require('mongoose');
const Tenant = require('../models/tenant.schema');
const Subscription = require('../models/subscription.schema');
const Admin = require('../models/admin.schema');
const Staff = require('../models/staff.schema');
const Student = require('../models/student.schema');
const { Plan, PlatformPayment, PlatformTicket, Announcement, AuditLog } = require('../models/platform.schema');
const { audit, notify, planAccess } = require('../services/platform.service');
const { featuresForPlan } = require('../services/plan-entitlements');

const DAY = 86400000;
const fail = (status, message) => Object.assign(new Error(message), { status });
const text = (value, max, label, required = true) => {
  const out = typeof value === 'string' ? value.trim() : '';
  if (required && !out) throw fail(400, `${label} is required`);
  if (out.length > max) throw fail(400, `${label} must be ${max} characters or fewer`);
  return out;
};
const whole = (value, min, max, label) => {
  const n = Number(value);
  if (value === '' || value === null || !Number.isInteger(n) || n < min || n > max) throw fail(400, `${label} must be a whole number from ${min} to ${max}`);
  return n;
};
const handle = (fn) => async (req, res) => {
  try {
    res.json({ success: true, ...(await fn(req)) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'That reference has already been recorded' });
    if (!error.status) console.error('Platform error:', error);
    res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Request failed' });
  }
};
const school = async (id) => {
  const tenant = mongoose.isValidObjectId(id) && await Tenant.findById(id);
  if (!tenant) throw fail(404, 'School not found');
  return tenant;
};
const paged = async (req, Model, filter, build = (q) => q) => {
  const page = whole(req.query.page || 1, 1, 100000, 'Page');
  const [items, total] = await Promise.all([
    build(Model.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20)).lean(),
    Model.countDocuments(filter)
  ]);
  return { items, page, total, pages: Math.ceil(total / 20) };
};

// ---- Charts: last 12 months, Lagos time ----
const charts = handle(async () => {
  const lagos = new Date(Date.now() + 3600000);
  const months = Array.from({ length: 12 }, (_, i) =>
    new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7));
  const since = new Date(`${months[0]}-01T00:00:00+01:00`);
  const byMonth = async (Model, field, sum = 1, match = {}) => {
    const rows = await Model.aggregate([
      { $match: { ...match, [field]: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: `$${field}`, timezone: 'Africa/Lagos' } }, value: { $sum: sum } } }
    ]);
    return months.map((m) => rows.find((r) => r._id === m)?.value || 0);
  };
  const [schools, students, revenueMinor] = await Promise.all([
    byMonth(Tenant, 'createdAt'), byMonth(Student, 'createdAt'),
    byMonth(PlatformPayment, 'paidAt', '$amountMinor', { currency: 'NGN' })
  ]);
  return { months, schools, students, revenueMinor };
});

// ---- School details ----
const details = handle(async (req) => {
  const tenant = await school(req.params.tenantId);
  const t = { tenant: tenant._id };
  const [subscription, students, staff, admins, payments, activity, tickets] = await Promise.all([
    Subscription.findOne(t).lean(), Student.countDocuments(t), Staff.countDocuments(t), Admin.countDocuments(t),
    PlatformPayment.find(t).sort({ paidAt: -1 }).limit(50).lean(),
    AuditLog.find(t).sort({ createdAt: -1 }).limit(50).lean(),
    PlatformTicket.find(t).sort({ updatedAt: -1 }).limit(20).select('subject status updatedAt').lean()
  ]);
  return { tenant, subscription, totals: { students, staff, admins }, payments, activity, tickets };
});

const users = handle(async (req) => {
  const tenant = await school(req.params.tenantId);
  const types = {
    admins: [Admin, 'name email role isActive createdAt'],
    staff: [Staff, 'firstName lastName email role createdAt'],
    students: [Student, 'Firstname Lastname firstName lastName email studentId createdAt']
  };
  const type = req.query.type || 'admins';
  if (!Object.hasOwn(types, type)) throw fail(400, 'Unknown user type');
  const [Model, fields] = types[type];
  return paged(req, Model, { tenant: tenant._id }, (q) => q.select(fields));
});

// ---- Approve, reject, suspend, reactivate ----
const transitions = {
  approve: { from: ['pending', 'rejected'], to: 'active', subject: 'Your school portal is approved', message: 'Your school has been approved. Sign in as administrator to finish setting up.' },
  reject: { from: ['pending'], to: 'rejected', reason: true, subject: 'Your school registration was not approved', message: 'We could not approve your school registration.' },
  suspend: { from: ['active'], to: 'suspended', subject: 'Your school portal is suspended', message: 'Your school portal has been suspended.' },
  reactivate: { from: ['suspended', 'deactivated'], to: 'active', subject: 'Your school portal is active again', message: 'Your school portal has been reactivated.' },
  deactivate: { from: ['active', 'suspended'], to: 'deactivated', subject: 'Your school portal is deactivated', message: 'Your school portal has been deactivated.' }
};

const changeStatus = async (req, tenantId, action, rawReason) => {
  if (!Object.hasOwn(transitions, action)) throw fail(400, 'Unknown action');
  const rule = transitions[action];
  const current = await school(tenantId);
  const reason = text(rawReason, 500, 'A reason', Boolean(rule.reason));
  // Conditional update, so two admins cannot apply conflicting actions
  const tenant = await Tenant.findOneAndUpdate(
    { _id: current._id, status: { $in: rule.from } },
    { status: rule.to, statusReason: reason },
    { new: true }
  );
  if (!tenant) throw fail(409, `Cannot ${action} a school that is ${current.status}`);
  await audit(req, `school.${action}`, tenant._id, `${tenant.name}: ${current.status} to ${rule.to}${reason ? `. Reason: ${reason}` : ''}`);
  const emailSent = await notify(tenant, rule.subject, reason ? `${rule.message}\nReason: ${reason}` : rule.message);
  return { tenant, emailSent };
};

// PATCH { status, reason }: the status asked for is turned into one of the allowed actions
const legacyStatus = handle(async (req) => {
  const wanted = req.body?.status;
  const current = await school(req.params.tenantId);
  const action = wanted === 'active'
    ? (['pending', 'rejected'].includes(current.status) ? 'approve' : 'reactivate')
    : { suspended: 'suspend', deactivated: 'deactivate', rejected: 'reject' }[wanted];
  if (!action) throw fail(400, 'Invalid tenant status');
  return changeStatus(req, current._id, action, req.body?.reason);
});

// ---- Plans, renewals, overdue ----
const listPlans = handle(async () => ({
  plans: (await Plan.find().sort({ priceMinor: 1 }).lean())
    .map((plan) => ({ ...plan, features: featuresForPlan(plan.key) }))
}));

const savePlan = handle(async (req) => {
  const b = req.body || {};
  const key = req.params.key;
  if (!Plan.schema.path('key').enumValues.includes(key)) throw fail(400, 'Unknown plan');
  const price = Number(b.price);
  if (b.price === '' || !Number.isFinite(price) || price < 0) throw fail(400, 'Price must be zero or more');
  const update = {
    priceMinor: Math.round(price * 100),
    studentLimit: whole(b.studentLimit, 0, 1000000, 'Student limit'),
    trialDays: whole(b.trialDays ?? 30, 0, 365, 'Trial days'),
    staffLimit: whole(b.staffLimit ?? 10, 0, 100000, 'Staff limit'),
    courseLimit: whole(b.courseLimit ?? 50, 0, 100000, 'Course limit'),
    features: featuresForPlan(key)
  };
  const plan = await Plan.findOneAndUpdate({ key }, update, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true });
  const schoolsUpdated = (await Subscription.updateMany({ plan: key }, planAccess(plan))).modifiedCount;
  await audit(req, 'plan.save', null, `${key}: NGN ${price} per month, ${plan.studentLimit} students, ${plan.trialDays} trial days; ${schoolsUpdated} schools updated`);
  return { plan, schoolsUpdated };
});

// Suggested starting plans. Only adds the ones not saved yet; the owner can edit every value.
const starters = [
  { key: 'basic', priceMinor: 1500000, studentLimit: 300, staffLimit: 30, courseLimit: 200, features: featuresForPlan('basic') },
  { key: 'standard', priceMinor: 3500000, studentLimit: 1000, staffLimit: 100, courseLimit: 600, features: featuresForPlan('standard') },
  { key: 'premium', priceMinor: 7500000, studentLimit: 3000, staffLimit: 300, courseLimit: 2000, features: featuresForPlan('premium') },
  { key: 'enterprise', priceMinor: 15000000, studentLimit: 10000, staffLimit: 1000, courseLimit: 10000, features: featuresForPlan('enterprise') }
];
const addStarterPlans = handle(async (req) => {
  const existing = await Plan.distinct('key');
  const added = starters.filter((p) => !existing.includes(p.key));
  if (added.length) await Plan.insertMany(added);
  await audit(req, 'plan.starters', null, added.length ? `Added: ${added.map((p) => p.key).join(', ')}` : 'Nothing to add');
  return { added: added.length };
});

const extendTrial = handle(async (req) => {
  const tenant = await school(req.params.tenantId);
  const days = whole(req.body?.days, 1, 180, 'Days');
  const sub = await Subscription.findOne({ tenant: tenant._id });
  if (!sub || sub.plan !== 'trial') throw fail(409, 'This school is not on a trial');
  sub.trialEndsAt = new Date(Math.max(Date.now(), sub.trialEndsAt?.getTime() || 0) + days * DAY);
  sub.currentPeriodEndsAt = sub.trialEndsAt;
  sub.status = 'trial';
  await sub.save();
  await audit(req, 'trial.extend', tenant._id, `${tenant.name}: trial extended by ${days} days`);
  return { subscription: sub };
});

const addMonths = (date, n) => {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d;
};

const recordPayment = handle(async (req) => {
  const tenant = await school(req.params.tenantId);
  const b = req.body || {};
  const plan = await Plan.findOne({ key: String(b.plan || '') });
  if (!plan || plan.key === 'trial') throw fail(400, 'Choose a paid plan that has a saved price');
  const months = whole(b.months, 1, 36, 'Months');
  const amount = Number(b.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw fail(400, 'Amount must be above zero');
  const method = String(b.method || '');
  if (!PlatformPayment.schema.path('method').enumValues.includes(method)) throw fail(400, 'Choose a payment method');
  const reference = text(b.reference, 100, 'Payment reference');
  return applyPlanPayment(req, tenant, plan, months, Math.round(amount * 100), method, reference);
});

const applyPlanPayment = async (req, tenant, plan, months, amountMinor, method, reference) => {
  const sub = await Subscription.findOne({ tenant: tenant._id });
  // Renewing early keeps the days already paid for
  const start = sub?.status === 'active' && sub.currentPeriodEndsAt > new Date() ? sub.currentPeriodEndsAt : new Date();
  const end = addMonths(start, months);
  const payment = await PlatformPayment.create({ tenant: tenant._id, plan: plan.key, amountMinor, method, reference, months, periodStart: start, periodEnd: end });
  await Subscription.findOneAndUpdate({ tenant: tenant._id },
    { plan: plan.key, status: 'active', currentPeriodEndsAt: end, ...planAccess(plan) },
    { upsert: true, setDefaultsOnInsert: true });
  const paid = `NGN ${(amountMinor / 100).toLocaleString('en-NG')}`;
  await audit(req, 'payment.record', tenant._id, `${tenant.name}: ${paid} for ${months} month(s) of ${plan.key}, ref ${reference}`);
  const emailSent = await notify(tenant, 'Subscription payment confirmed', `We received ${paid}. Your ${plan.key} plan runs until ${end.toDateString()}.`);
  return { payment, emailSent };
};

const overdueFilter = (now = new Date()) => ({ $or: [
  { status: { $in: ['past_due', 'expired'] } },
  { status: 'active', currentPeriodEndsAt: { $lt: now } },
  { status: 'trial', trialEndsAt: { $lt: now } }
] });

const overdue = handle(async (req) => paged(req, Subscription, overdueFilter(), (q) => q.populate('tenant', 'name contactEmail status slug')));

const remind = handle(async (req) => {
  const tenant = await school(req.params.tenantId);
  if (!await Subscription.exists({ tenant: tenant._id, ...overdueFilter() })) throw fail(409, 'This school is not overdue');
  const emailSent = await notify(tenant, 'Your subscription is overdue', 'Your subscription has lapsed. Please renew to keep using the portal.');
  await audit(req, 'payment.reminder', tenant._id, `${tenant.name}: overdue reminder ${emailSent ? 'sent' : 'failed to send'}`);
  return { emailSent };
});

// ---- Tickets ----
const listTickets = handle(async (req) => {
  const filter = req.query.status ? { status: String(req.query.status) } : {};
  return paged(req, PlatformTicket, filter, (q) => q.populate('tenant', 'name'));
});

const updateTicket = handle(async (req) => {
  const ticket = mongoose.isValidObjectId(req.params.id) && await PlatformTicket.findById(req.params.id);
  if (!ticket) throw fail(404, 'Ticket not found');
  const reply = text(req.body?.reply, 4000, 'Reply', false);
  const next = req.body?.status;
  if (next && !PlatformTicket.schema.path('status').enumValues.includes(next)) throw fail(400, 'Invalid status');
  if (!reply && (!next || next === ticket.status)) throw fail(400, 'Write a reply or change the status');
  if (reply) ticket.messages.push({ from: 'platform', name: req.superAdmin.name, body: reply });
  if (next) ticket.status = next;
  await ticket.save();
  const tenant = await Tenant.findById(ticket.tenant);
  await audit(req, 'ticket.update', ticket.tenant, `"${ticket.subject}": ${reply ? 'replied, ' : ''}status ${ticket.status}`);
  const emailSent = reply && tenant ? await notify(tenant, `Reply to your support ticket: ${ticket.subject}`, reply) : null;
  return { ticket, emailSent };
});

// ---- Announcements ----
const listAnnouncements = handle(async (req) => paged(req, Announcement, {}, (q) => q.populate('tenants', 'name')));

const announce = handle(async (req) => {
  const b = req.body || {};
  const title = text(b.title, 150, 'Title');
  const body = text(b.body, 4000, 'Message');
  if (!['all', 'selected'].includes(b.audience)) throw fail(400, 'Choose who receives this');
  let ids = [];
  if (b.audience === 'selected') {
    ids = [...new Set(Array.isArray(b.tenants) ? b.tenants.map(String) : [])];
    if (!ids.length || !ids.every((id) => mongoose.isValidObjectId(id)) || await Tenant.countDocuments({ _id: { $in: ids } }) !== ids.length) {
      throw fail(400, 'Select at least one valid school');
    }
  }
  const item = await Announcement.create({ title, body, audience: b.audience, tenants: ids });
  const targets = await Tenant.find(b.audience === 'all' ? { status: 'active' } : { _id: { $in: ids } }).select('slug contactEmail').lean();
  if (b.sendEmail !== false) {
    for (let i = 0; i < targets.length; i += 5) {
      const results = await Promise.all(targets.slice(i, i + 5).map((t) => notify(t, title, body)));
      item.email.sent += results.filter(Boolean).length;
      item.email.failed += results.filter((ok) => !ok).length;
    }
    await item.save();
  }
  await audit(req, 'announcement.send', null, `"${title}" to ${b.audience === 'all' ? 'all active schools' : `${ids.length} selected school(s)`}`);
  return { announcement: item };
});

const listAudit = handle(async (req) => {
  const filter = req.query.action ? { action: String(req.query.action) } : {};
  return paged(req, AuditLog, filter, (q) => q.populate('tenant', 'name'));
});

module.exports = { addStarterPlans, applyPlanPayment, school, whole, handle, fail, text, paged, charts, details, users, legacyStatus, listPlans, savePlan, extendTrial, recordPayment, overdue, remind, listTickets, updateTicket, listAnnouncements, announce, listAudit, overdueFilter };
