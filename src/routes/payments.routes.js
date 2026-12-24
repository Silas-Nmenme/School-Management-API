const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireActiveSubscription } = require('../middlewares/subscription');
const { createInvoice, listInvoices, initializePayment, paystackWebhook, flutterwaveWebhook } = require('../controller/payments.controller');

const router = express.Router();

router.post('/webhooks/paystack', paystackWebhook);
router.post('/webhooks/flutterwave', flutterwaveWebhook);
router.post('/invoices', isAuthenticated, requireRole('admin', 'superadmin', 'finance'), requireActiveSubscription, createInvoice);
router.get('/invoices', isAuthenticated, requireRole('admin', 'superadmin', 'finance', 'student'), requireActiveSubscription, listInvoices);
router.post('/initialize', isAuthenticated, requireRole('admin', 'superadmin', 'finance', 'student'), requireActiveSubscription, initializePayment);

module.exports = router;
