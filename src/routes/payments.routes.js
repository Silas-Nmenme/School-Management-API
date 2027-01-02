const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireActiveSubscription, requireFeature } = require('../middlewares/subscription');
const { getReceipt, recordPayment, createInvoice, listInvoices, listInvoiceStudents, initializePayment, paystackWebhook, flutterwaveWebhook } = require('../controller/payments.controller');

const router = express.Router();

router.post('/webhooks/paystack', paystackWebhook);
router.post('/webhooks/flutterwave', flutterwaveWebhook);
router.post('/invoices', isAuthenticated, requireRole('admin', 'superadmin', 'finance'), requireActiveSubscription, createInvoice);
router.get('/invoices', isAuthenticated, requireRole('admin', 'superadmin', 'finance', 'student'), requireActiveSubscription, listInvoices);
router.get('/invoices/:invoiceId/receipt', isAuthenticated, requireRole('admin', 'superadmin', 'finance', 'student'), requireActiveSubscription, getReceipt);
router.post('/invoices/:invoiceId/record', isAuthenticated, requireRole('admin', 'superadmin', 'finance'), requireActiveSubscription, recordPayment);
const b = require('../controller/billing.controller');
const { requireTenant } = require('../middlewares/tenant');
const school = [isAuthenticated, requireTenant];
const tools = require('../controller/school-tools.controller');
router.post('/invoices/bulk', ...school, requireRole('admin', 'finance'), requireActiveSubscription, requireFeature('bulk_tools'), tools.bulkInvoice);
router.put('/invoices/:invoiceId/instalments', ...school, requireRole('admin', 'finance'), requireActiveSubscription, require('../controller/reports.controller').setInstalments);
router.get('/students', ...school, requireRole('admin', 'superadmin', 'finance'), requireActiveSubscription, listInvoiceStudents);
router.get('/bank-account', ...school, requireRole('admin', 'finance', 'student'), b.getSchoolBank);
router.put('/bank-account', ...school, requireRole('admin'), b.saveSchoolBank);
router.post('/invoices/:invoiceId/transfer', ...school, requireRole('student'), requireActiveSubscription, b.submitTransfer);
router.get('/transfers', ...school, requireRole('admin', 'finance', 'student'), requireActiveSubscription, b.listTransfers);
router.post('/transfers/:id/:decision', ...school, requireRole('admin', 'finance'), requireActiveSubscription, b.reviewTransfer);

router.post('/initialize', isAuthenticated, requireRole('admin', 'superadmin', 'finance', 'student'), requireActiveSubscription, initializePayment);

module.exports = router;
