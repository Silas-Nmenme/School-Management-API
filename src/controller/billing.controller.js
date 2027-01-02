// Offline bank transfers: students pay the school, schools pay the platform.
const mongoose = require('mongoose');
const Tenant = require('../models/tenant.schema');
const Invoice = require('../models/invoice.schema');
const Payment = require('../models/payment.schema');
const Subscription = require('../models/subscription.schema');
const { Plan, PlanTransfer, PlatformSetting, PlatformPayment } = require('../models/platform.schema');
const { handle, fail, text, whole, school, applyPlanPayment, paged } = require('./platform.controller');
const { audit, notify, notifyOwners } = require('../services/platform.service');
const { emailStudent, money } = require('../services/student-mail');
const { featuresForPlan } = require('../services/plan-entitlements');

const OPEN = ['issued', 'partially_paid', 'overdue'];
const account = (body = {}) => {
  const bankName = text(body.bankName, 100, 'Bank name');
  const accountName = text(body.accountName, 100, 'Account name');
  const accountNumber = text(body.accountNumber, 10, 'Account number');
  if (!/^\d{10}$/.test(accountNumber)) throw fail(400, 'Account number must be 10 digits');
  return { bankName, accountName, accountNumber };
};
const complete = (a) => a?.accountNumber ? { bankName: a.bankName, accountName: a.accountName, accountNumber: a.accountNumber } : null;
const paidSoFar = async (invoice) => (await Payment.find({ tenant: invoice.tenant, invoice: invoice._id, status: 'successful' }).select('amountMinor'))
  .reduce((sum, p) => sum + p.amountMinor, 0);

const getSchoolBank = handle(async (req) => ({ bankAccount: complete((await Tenant.findById(req.tenantId)).bankAccount) }));
const saveSchoolBank = handle(async (req) => {
  const bankAccount = account(req.body);
  await Tenant.updateOne({ _id: req.tenantId }, { bankAccount });
  return { bankAccount };
});

const submitTransfer = handle(async (req) => {
  const b = req.body || {};
  const invoice = mongoose.isValidObjectId(req.params.invoiceId)
    && await Invoice.findOne({ _id: req.params.invoiceId, tenant: req.tenantId, student: req.auth.id, status: { $in: OPEN } });
  if (!invoice) throw fail(404, 'Payable invoice not found');
  if (!complete((await Tenant.findById(req.tenantId)).bankAccount)) throw fail(409, 'Your school has not added its bank account yet');
  const amountMinor = Math.round(Number(b.amount) * 100);
  const balance = invoice.amountMinor - await paidSoFar(invoice);
  if (!Number.isInteger(amountMinor) || amountMinor < 1 || amountMinor > balance) throw fail(400, 'Enter an amount up to the invoice balance');
  const paidOn = new Date(b.paidOn);
  if (Number.isNaN(paidOn.getTime()) || paidOn > new Date(Date.now() + 86400000)) throw fail(400, 'Enter the date you made the transfer');
  if (await Payment.exists({ invoice: invoice._id, provider: 'bank_transfer', status: 'pending' })) throw fail(409, 'A transfer for this invoice is already awaiting confirmation');
  const reference = text(b.reference, 100, 'Transfer reference');
  if (await Payment.exists({ tenant: req.tenantId, providerReference: reference })) throw fail(409, 'That reference has already been used');
  let receipt;
  if (b.receiptAssetId) {
    const asset = mongoose.isValidObjectId(b.receiptAssetId) && await require('../models/file-asset.schema').findOne({ _id: b.receiptAssetId, tenant: req.tenantId, owner: req.auth.id, status: 'uploaded' });
    if (!asset) throw fail(400, 'The receipt did not upload. Choose the file again.');
    receipt = asset._id;
  }
  const payment = await Payment.create({ tenant: req.tenantId, invoice: invoice._id, student: invoice.student, provider: 'bank_transfer', providerReference: reference, currency: invoice.currency, amountMinor, status: 'pending', transfer: { payerName: text(b.payerName, 100, 'Sender name'), paidOn, receipt } });
  return { payment };
});

const listTransfers = handle(async (req) => {
  const filter = { tenant: req.tenantId, provider: 'bank_transfer', transfer: { $exists: true } };
  if (req.auth.role === 'student') filter.student = req.auth.id;
  else if (req.query.status) filter.status = String(req.query.status);
  return paged(req, Payment, filter, (q) => q.select('-providerResponse').populate('invoice', 'invoiceNumber description').populate('student', 'Firstname Lastname studentId'));
});

const reviewTransfer = handle(async (req) => {
  const { id, decision } = req.params;
  if (!['confirm', 'reject'].includes(decision)) throw fail(404, 'Unknown action');
  const reason = decision === 'reject' ? text(req.body?.reason, 300, 'A reason') : undefined;
  const filter = { _id: mongoose.isValidObjectId(id) ? id : null, tenant: req.tenantId, provider: 'bank_transfer', status: 'pending', transfer: { $exists: true } };
  const waiting = await Payment.findOne(filter);
  if (!waiting) throw fail(404, 'No transfer is waiting for confirmation with that ID');
  const invoice = await Invoice.findOne({ _id: waiting.invoice, tenant: req.tenantId });
  if (decision === 'confirm' && (!invoice || !OPEN.includes(invoice.status) || waiting.amountMinor > invoice.amountMinor - await paidSoFar(invoice))) {
    throw fail(409, 'The invoice no longer has this much outstanding. Reject this transfer instead.');
  }
  // Conditional update so a double click cannot confirm twice
  const payment = await Payment.findOneAndUpdate(filter, decision === 'confirm'
    ? { status: 'successful', paidAt: new Date(), reviewedBy: req.auth.email }
    : { status: 'cancelled', rejectionReason: reason, reviewedBy: req.auth.email }, { new: true });
  if (!payment) throw fail(409, 'This transfer was already reviewed');
  const amount = money(payment.currency, payment.amountMinor);
  if (decision === 'confirm') {
    invoice.status = await paidSoFar(invoice) >= invoice.amountMinor ? 'paid' : 'partially_paid';
    invoice.paidAt = invoice.status === 'paid' ? new Date() : null;
    await invoice.save();
  }
  const emailSent = await emailStudent(payment.student,
    decision === 'confirm' ? 'School fees payment confirmed' : 'We could not confirm your school fees payment',
    decision === 'confirm'
      ? `Your school fees payment of ${amount} for ${invoice.description} (invoice ${invoice.invoiceNumber}) has been confirmed.`
      : `Your transfer of ${amount} could not be confirmed. Reason: ${reason}`);
  return { payment, emailSent };
});

// ---- School pays the platform ----
const getPlatformBank = handle(async () => ({ bankAccount: complete((await PlatformSetting.findOne({ key: 'main' }))?.bankAccount) }));
const savePlatformBank = handle(async (req) => {
  const bankAccount = account(req.body);
  await PlatformSetting.updateOne({ key: 'main' }, { bankAccount }, { upsert: true });
  await audit(req, 'bank.update', null, `Platform account set to ${bankAccount.bankName}, ending ${bankAccount.accountNumber.slice(-4)}`);
  return { bankAccount };
});

const myBilling = handle(async (req) => {
  const [plans, subscription, setting, transfers, payments] = await Promise.all([
    Plan.find({ key: { $ne: 'trial' }, priceMinor: { $gt: 0 } }).sort({ priceMinor: 1 }).lean()
      .then((plans) => plans.map((plan) => ({ ...plan, features: featuresForPlan(plan.key) }))),
    Subscription.findOne({ tenant: req.tenantId }).lean(),
    PlatformSetting.findOne({ key: 'main' }).lean(),
    PlanTransfer.find({ tenant: req.tenantId }).sort({ createdAt: -1 }).limit(20).lean(),
    PlatformPayment.find({ tenant: req.tenantId }).sort({ paidAt: -1 }).limit(20).lean()
  ]);
  const count = (name) => require(`../models/${name}.schema`).countDocuments({ tenant: req.tenantId, ...(name === 'course' && { seeded: { $ne: true } }) });
  const [students, staff, courses] = await Promise.all(['student', 'staff', 'course'].map(count));
  return { usage: { students, staff, courses }, plans, subscription, bankAccount: complete(setting?.bankAccount), transfers, payments };
});

const submitPlanTransfer = handle(async (req) => {
  const b = req.body || {};
  if (!complete((await PlatformSetting.findOne({ key: 'main' }))?.bankAccount)) throw fail(409, 'Plan payment details are not available yet');
  const plan = await Plan.findOne({ key: String(b.plan || ''), priceMinor: { $gt: 0 } });
  if (!plan || plan.key === 'trial') throw fail(400, 'Choose a plan');
  const months = whole(b.months, 1, 36, 'Months');
  const reference = text(b.reference, 100, 'Transfer reference');
  if (await PlanTransfer.exists({ tenant: req.tenantId, status: 'pending' })) throw fail(409, 'You already have a payment awaiting confirmation');
  if (await PlatformPayment.exists({ reference })) throw fail(409, 'That reference has already been used');
  // The amount comes from the saved price, never from the browser
  const transfer = await PlanTransfer.create({ tenant: req.tenantId, plan: plan.key, months, amountMinor: plan.priceMinor * months, payerName: text(b.payerName, 100, 'Sender name'), reference });
  await notifyOwners('A school has reported a plan payment',
    `${req.tenant.name} says it sent NGN ${(transfer.amountMinor / 100).toLocaleString('en-NG')} for ${months} month(s) of ${plan.key}. Reference: ${reference}. Check your bank account, then confirm it under Console, Plans and billing.`);
  return { transfer };
});

const listPlanTransfers = handle(async (req) => paged(req, PlanTransfer, { status: 'pending' }, (q) => q.populate('tenant', 'name')));

const reviewPlanTransfer = handle(async (req) => {
  const { id, decision } = req.params;
  if (!['confirm', 'reject'].includes(decision)) throw fail(404, 'Unknown action');
  const reason = decision === 'reject' ? text(req.body?.reason, 300, 'A reason') : undefined;
  const transfer = mongoose.isValidObjectId(id) && await PlanTransfer.findOneAndUpdate({ _id: id, status: 'pending' },
    { status: decision === 'confirm' ? 'confirmed' : 'rejected', rejectionReason: reason }, { new: true });
  if (!transfer) throw fail(409, 'This payment was already reviewed');
  const tenant = await school(transfer.tenant);
  if (decision === 'reject') {
    await audit(req, 'payment.reject', tenant._id, `${tenant.name}: transfer ${transfer.reference} rejected. ${reason}`);
    return { transfer, emailSent: await notify(tenant, 'We could not confirm your plan payment', `Reference ${transfer.reference}. Reason: ${reason}`) };
  }
  try {
    const plan = await Plan.findOne({ key: transfer.plan });
    const { emailSent } = await applyPlanPayment(req, tenant, plan, transfer.months, transfer.amountMinor, 'bank_transfer', transfer.reference);
    return { transfer, emailSent };
  } catch (error) {
    await PlanTransfer.updateOne({ _id: transfer._id }, { status: 'pending' });
    throw error;
  }
});

module.exports = { getSchoolBank, saveSchoolBank, submitTransfer, listTransfers, reviewTransfer, getPlatformBank, savePlatformBank, myBilling, submitPlanTransfer, listPlanTransfers, reviewPlanTransfer };
