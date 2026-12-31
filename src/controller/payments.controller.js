const crypto = require('crypto');
const Invoice = require('../models/invoice.schema');
const Payment = require('../models/payment.schema');
const Student = require('../models/student.schema');
const { tenantFilter } = require('../middlewares/tenant');
const { getInvoiceBalance } = require('../services/invoice-balance');

const { emailStudent, money } = require('../services/student-mail');

const listInvoiceStudents = async (req, res) => {
  try {
    const students = await Student.find(tenantFilter(req))
      .select('_id studentId Firstname Lastname email')
      .sort({ Lastname: 1, Firstname: 1 })
      .lean();
    res.status(200).json({ success: true, students });
  } catch (error) {
    console.error('Invoice student list error:', error);
    res.status(500).json({ success: false, message: 'Failed to load students' });
  }
};

const Tenant = require('../models/tenant.schema');
const { nextInstalment, overdueMinor } = require('../services/instalments');
const { notifyStudents } = require('../services/notify-students');

const createInvoice = async (req, res) => {
  try {
    const { student, description, currency = 'NGN', amountMinor, dueAt } = req.body;
    if (!description || !Number.isFinite(Number(amountMinor)) || Number(amountMinor) <= 0) {
      return res.status(400).json({ success: false, message: 'Description and a positive amount are required' });
    }
    if (student && !await Student.exists(tenantFilter(req, { _id: student }))) {
      return res.status(404).json({ success: false, message: 'Student not found in this school' });
    }
    const invoiceNumber = `${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const invoice = await Invoice.create({
      tenant: req.tenantId,
      student: student || null,
      invoiceNumber,
      description,
      currency,
      amountMinor: Number(amountMinor),
      status: 'issued',
      issuedAt: new Date(),
      dueAt: dueAt ? new Date(dueAt) : null
    });
    if (student) await notifyStudents(req.tenantId, [student], 'New invoice', `${description} has been added to your account.`);
    res.status(201).json({ success: true, invoice });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create invoice' });
  }
};

const listInvoices = async (req, res) => {
  const query = tenantFilter(req);
  if (req.query.student) query.student = req.query.student;
  if (req.query.status) query.status = req.query.status;
  if (req.auth.role === 'student') query.student = req.auth.id;
  const invoices = await Invoice.find(query).sort({ createdAt: -1 });
  if (!invoices.length) return res.status(200).json({ success: true, invoices: [] });

  const paymentMatch = {
    invoice: { $in: invoices.map(invoice => invoice._id) },
    status: 'successful'
  };
  if (req.tenantId) paymentMatch.tenant = req.tenantId;
  const payments = await Payment.aggregate([
    { $match: paymentMatch },
    { $group: { _id: '$invoice', paidMinor: { $sum: '$amountMinor' } } }
  ]);
  const paidByInvoice = new Map(payments.map(payment => [String(payment._id), payment.paidMinor]));
  const invoicesWithBalances = invoices.map(invoice => {
    const record = invoice.toObject();
    return {
      ...record,
      ...getInvoiceBalance(record.amountMinor, [paidByInvoice.get(String(record._id)) || 0])
    };
  });
  res.status(200).json({ success: true, invoices: invoicesWithBalances });
};

const getReceipt = async (req, res) => {
  try {
    const query = tenantFilter(req, { _id: req.params.invoiceId });
    if (req.auth.role === 'student') query.student = req.auth.id;
    const invoice = await Invoice.findOne(query).populate('student', 'Firstname Lastname studentId email phone').lean();
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
    const payments = await Payment.find(tenantFilter(req, { invoice: invoice._id, status: 'successful' })).sort({ paidAt: -1 }).select('-providerResponse').lean();
    const { name, logoUrl, address, contactEmail, contactPhone, bankAccount } = req.tenant;
    res.status(200).json({ success: true, invoice, payments, school: { name, logoUrl, address, contactEmail, contactPhone, bankAccount } });
  } catch (error) {
    console.error('Receipt error:', error);
    res.status(500).json({ success: false, message: 'Failed to load receipt' });
  }
};

const recordPayment = async (req, res) => {
  try {
    const { method, amountMinor, reference } = req.body;
    const amount = Number(amountMinor);
    if (!['cash', 'bank_transfer', 'pos'].includes(method) || !Number.isInteger(amount) || amount < 1) {
      return res.status(400).json({ success: false, message: 'A valid method and amount are required' });
    }
    const invoice = await Invoice.findOne(tenantFilter(req, { _id: req.params.invoiceId, status: { $in: ['issued', 'partially_paid', 'overdue'] } }));
    if (!invoice) return res.status(404).json({ success: false, message: 'No open invoice found' });
    const earlier = await Payment.find(tenantFilter(req, { invoice: invoice._id, status: 'successful' }));
    const paid = earlier.reduce((sum, item) => sum + item.amountMinor, 0);
    if (paid + amount > invoice.amountMinor) return res.status(400).json({ success: false, message: 'Amount is more than the balance' });
    await Payment.create({ tenant: req.tenantId, invoice: invoice._id, student: invoice.student, provider: method, providerReference: reference || `OFF-${Date.now()}`, currency: invoice.currency, amountMinor: amount, status: 'successful', paidAt: new Date() });
    invoice.status = paid + amount === invoice.amountMinor ? 'paid' : 'partially_paid';
    if (invoice.status === 'paid') invoice.paidAt = new Date();
    await invoice.save();
    const emailSent = await emailStudent(invoice.student, 'School fees payment confirmed',
      `Your payment of ${money(invoice.currency, amount)} for ${invoice.description} (invoice ${invoice.invoiceNumber}) has been confirmed.`);
    res.status(201).json({ success: true, emailSent });
  } catch (error) {
    console.error('Record payment error:', error);
    res.status(error.code === 11000 ? 409 : 500).json({ success: false, message: error.code === 11000 ? 'That reference is already recorded' : 'Failed to record payment' });
  }
};

const initializePayment = async (req, res) => {
  try {
    const { invoiceId, provider = 'paystack', callbackUrl, email } = req.body;
    if (!['paystack', 'flutterwave'].includes(provider)) {
      return res.status(400).json({ success: false, message: 'Unsupported payment provider' });
    }
    const invoiceQuery = tenantFilter(req, {
      _id: invoiceId,
      status: { $in: ['issued', 'partially_paid', 'overdue'] }
    });
    if (req.auth.role === 'student') invoiceQuery.student = req.auth.id;
    const invoice = await Invoice.findOne(invoiceQuery);
    if (!invoice) return res.status(404).json({ success: false, message: 'Payable invoice not found' });

    const successfulPayments = await Payment.find(tenantFilter(req, {
      invoice: invoice._id,
      status: 'successful'
    })).select('amountMinor');
    const { balanceMinor } = getInvoiceBalance(
      invoice.amountMinor,
      successfulPayments.map(payment => payment.amountMinor)
    );
    if (balanceMinor < 1) {
      return res.status(409).json({ success: false, message: 'This invoice has already been paid' });
    }
    // On an instalment plan, online payment collects only the next part
    const chargeMinor = nextInstalment(invoice, invoice.amountMinor - balanceMinor, balanceMinor);

    let payerEmail = email;
    if (req.auth.role === 'student') {
      const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id })).select('email');
      if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
      payerEmail = student.email;
    }
    if (!payerEmail) return res.status(400).json({ success: false, message: 'Customer email is required' });
    if (provider === 'paystack' && !process.env.PAYSTACK_SECRET_KEY) {
      return res.status(503).json({ success: false, message: 'Paystack is not configured for this school' });
    }
    if (provider === 'flutterwave' && !process.env.FLW_SECRET_KEY) {
      return res.status(503).json({ success: false, message: 'Flutterwave is not configured for this school' });
    }

    // Without the school's own subaccount the money would land in the platform's account
    const school = req.tenant?.gateway ? req.tenant : await Tenant.findById(req.tenantId).select('gateway');
    const subaccount = school?.gateway?.[`${provider}Subaccount`];
    if (!subaccount) {
      return res.status(409).json({ success: false, message: 'Online payment is not set up for this school yet. Please pay by bank transfer.' });
    }

    const providerReference = `${provider}-${invoice.invoiceNumber}-${crypto.randomBytes(6).toString('hex')}`;
    const payment = await Payment.create({
      tenant: req.tenantId,
      invoice: invoice._id,
      student: invoice.student,
      provider,
      providerReference,
      currency: invoice.currency,
      amountMinor: chargeMinor,
      status: 'pending'
    });

    let checkoutUrl;
    if (provider === 'paystack') {
      const response = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: payerEmail,
          amount: chargeMinor,
          reference: providerReference,
          currency: invoice.currency,
          callback_url: callbackUrl,
          subaccount,
          bearer: 'subaccount',
          metadata: { tenantId: String(req.tenantId), invoiceId: String(invoice._id) }
        })
      });
      const data = await response.json();
      if (!response.ok || !data.status) throw new Error(data.message || 'Paystack initialization failed');
      checkoutUrl = data.data.authorization_url;
      payment.providerResponse = data;
      await payment.save();
    } else {
      const response = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          tx_ref: providerReference,
          amount: chargeMinor / 100,
          currency: invoice.currency,
          redirect_url: callbackUrl,
          subaccounts: [{ id: subaccount }],
          customer: { email: payerEmail },
          meta: { tenantId: String(req.tenantId), invoiceId: String(invoice._id) }
        })
      });
      const data = await response.json();
      if (!response.ok || data.status !== 'success') throw new Error(data.message || 'Flutterwave initialization failed');
      checkoutUrl = data.data.link;
      payment.providerResponse = data;
      await payment.save();
    }

    res.status(201).json({ success: true, paymentId: payment._id, providerReference, checkoutUrl });
  } catch (error) {
    console.error('Payment initialization error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to initialize payment' });
  }
};

const settleSuccessfulPayment = async (payment, providerResponse) => {
  payment.status = 'successful';
  payment.paidAt = new Date();
  payment.providerResponse = providerResponse;
  await payment.save();

  const invoice = await Invoice.findOne({ _id: payment.invoice, tenant: payment.tenant });
  if (!invoice || invoice.status === 'cancelled') return;

  const totals = await Payment.aggregate([
    { $match: { tenant: payment.tenant, invoice: invoice._id, status: 'successful' } },
    { $group: { _id: null, paidMinor: { $sum: '$amountMinor' } } }
  ]);
  const paidMinor = totals[0]?.paidMinor || 0;
  invoice.status = paidMinor >= invoice.amountMinor ? 'paid' : 'partially_paid';
  invoice.paidAt = invoice.status === 'paid' ? new Date() : null;
  await invoice.save();
};

const paystackWebhook = async (req, res) => {
  try {
    const signature = req.get('x-paystack-signature');
    if (!process.env.PAYSTACK_SECRET_KEY || !signature) return res.status(401).json({ success: false, message: 'Invalid webhook' });
    const expected = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(req.rawBody || '').digest('hex');
    if (signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      return res.status(401).json({ success: false, message: 'Invalid webhook signature' });
    }
    const event = req.body;
    if (event.event === 'charge.success') {
      const reference = event.data?.reference;
      const payment = await Payment.findOne({ provider: 'paystack', providerReference: reference });
      if (payment) {
        if (Number(event.data.amount) !== payment.amountMinor || event.data.currency !== payment.currency) {
          return res.status(400).json({ success: false, message: 'Payment amount or currency does not match' });
        }
        if (payment.status !== 'successful') await settleSuccessfulPayment(payment, event);
      }
    }
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Paystack webhook processing error:', error);
    res.status(500).json({ success: false, message: 'Webhook processing failed' });
  }
};

const flutterwaveWebhook = async (req, res) => {
  try {
    const signature = req.get('verif-hash');
    if (!process.env.FLW_WEBHOOK_HASH || signature !== process.env.FLW_WEBHOOK_HASH) {
      return res.status(401).json({ success: false, message: 'Invalid webhook' });
    }
    const event = req.body;
    if (event.event === 'charge.completed' && event.data?.status === 'successful') {
      const reference = event.data.tx_ref;
      const payment = await Payment.findOne({ provider: 'flutterwave', providerReference: reference });
      if (payment) {
        if (Math.round(Number(event.data.amount) * 100) !== payment.amountMinor || event.data.currency !== payment.currency) {
          return res.status(400).json({ success: false, message: 'Payment amount or currency does not match' });
        }
        if (payment.status !== 'successful') await settleSuccessfulPayment(payment, event);
      }
    }
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Flutterwave webhook processing error:', error);
    res.status(500).json({ success: false, message: 'Webhook processing failed' });
  }
};

module.exports = { getReceipt, recordPayment, createInvoice, listInvoices, listInvoiceStudents, initializePayment, paystackWebhook, flutterwaveWebhook };
