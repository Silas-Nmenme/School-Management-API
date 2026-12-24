const crypto = require('crypto');
const Invoice = require('../models/invoice.schema');
const Payment = require('../models/payment.schema');
const { tenantFilter } = require('../middlewares/tenant');

const createInvoice = async (req, res) => {
  try {
    const { student, description, currency = 'NGN', amountMinor, dueAt } = req.body;
    if (!description || !Number.isFinite(Number(amountMinor)) || Number(amountMinor) <= 0) {
      return res.status(400).json({ success: false, message: 'Description and a positive amount are required' });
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
    res.status(201).json({ success: true, invoice });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create invoice' });
  }
};

const listInvoices = async (req, res) => {
  const query = tenantFilter(req);
  if (req.query.student) query.student = req.query.student;
  if (req.query.status) query.status = req.query.status;
  const invoices = await Invoice.find(query).sort({ createdAt: -1 });
  res.status(200).json({ success: true, invoices });
};

const initializePayment = async (req, res) => {
  try {
    const { invoiceId, provider = 'paystack', callbackUrl, email } = req.body;
    if (!['paystack', 'flutterwave'].includes(provider)) {
      return res.status(400).json({ success: false, message: 'Unsupported payment provider' });
    }
    const invoice = await Invoice.findOne(tenantFilter(req, { _id: invoiceId, status: { $in: ['issued', 'partially_paid', 'overdue'] } }));
    if (!invoice) return res.status(404).json({ success: false, message: 'Payable invoice not found' });
    if (!email) return res.status(400).json({ success: false, message: 'Customer email is required' });

    const providerReference = `${provider}-${invoice.invoiceNumber}-${crypto.randomBytes(6).toString('hex')}`;
    const payment = await Payment.create({
      tenant: req.tenantId,
      invoice: invoice._id,
      student: invoice.student,
      provider,
      providerReference,
      currency: invoice.currency,
      amountMinor: invoice.amountMinor,
      status: 'pending'
    });

    let checkoutUrl;
    if (provider === 'paystack') {
      if (!process.env.PAYSTACK_SECRET_KEY) throw new Error('Paystack is not configured');
      const response = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email,
          amount: invoice.amountMinor,
          reference: providerReference,
          currency: invoice.currency,
          callback_url: callbackUrl,
          metadata: { tenantId: String(req.tenantId), invoiceId: String(invoice._id) }
        })
      });
      const data = await response.json();
      if (!response.ok || !data.status) throw new Error(data.message || 'Paystack initialization failed');
      checkoutUrl = data.data.authorization_url;
      payment.providerResponse = data;
      await payment.save();
    } else {
      if (!process.env.FLW_SECRET_KEY) throw new Error('Flutterwave is not configured');
      const response = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          tx_ref: providerReference,
          amount: invoice.amountMinor / 100,
          currency: invoice.currency,
          redirect_url: callbackUrl,
          customer: { email },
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
        payment.status = 'successful';
        payment.paidAt = new Date();
        payment.providerResponse = event;
        await payment.save();
        await Invoice.findByIdAndUpdate(payment.invoice, { status: 'paid', paidAt: new Date() });
      }
    }
    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Webhook processing failed' });
  }
};

const flutterwaveWebhook = async (req, res) => {
  const signature = req.get('verif-hash');
  if (!process.env.FLW_WEBHOOK_HASH || signature !== process.env.FLW_WEBHOOK_HASH) {
    return res.status(401).json({ success: false, message: 'Invalid webhook' });
  }
  const event = req.body;
  if (event.event === 'charge.completed' && event.data?.status === 'successful') {
    const reference = event.data.tx_ref;
    const payment = await Payment.findOne({ provider: 'flutterwave', providerReference: reference });
    if (payment) {
      payment.status = 'successful';
      payment.paidAt = new Date();
      payment.providerResponse = event;
      await payment.save();
      await Invoice.findByIdAndUpdate(payment.invoice, { status: 'paid', paidAt: new Date() });
    }
  }
  res.status(200).json({ success: true });
};

module.exports = { createInvoice, listInvoices, initializePayment, paystackWebhook, flutterwaveWebhook };
