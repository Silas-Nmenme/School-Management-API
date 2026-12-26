// School administrators' side of tickets and announcements. Always scoped to their own school.
const router = require('express').Router();
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireTenant } = require('../middlewares/tenant');
const { handle, fail, text, paged } = require('../controller/platform.controller');
const { PlatformTicket, Announcement } = require('../models/platform.schema');
const mongoose = require('mongoose');

router.use(isAuthenticated, requireRole('admin'), requireTenant);
router.get('/tickets', handle((req) => paged(req, PlatformTicket, { tenant: req.tenantId })));
router.post('/tickets', handle(async (req) => ({ ticket: await PlatformTicket.create({
  tenant: req.tenantId,
  subject: text(req.body?.subject, 150, 'Subject'),
  messages: [{ from: 'school', name: req.auth.email, body: text(req.body?.message, 4000, 'Message') }]
}) })));
router.post('/tickets/:id/reply', handle(async (req) => {
  const body = text(req.body?.message, 4000, 'Message');
  const ticket = mongoose.isValidObjectId(req.params.id) && await PlatformTicket.findOne({ _id: req.params.id, tenant: req.tenantId });
  if (!ticket) throw fail(404, 'Ticket not found');
  if (ticket.status === 'closed') throw fail(409, 'This ticket is closed. Open a new one.');
  ticket.messages.push({ from: 'school', name: req.auth.email, body });
  ticket.status = 'open';
  await ticket.save();
  return { ticket };
}));
router.get('/announcements', handle(async (req) => {
  const data = await paged(req, Announcement, { $or: [{ audience: 'all' }, { tenants: req.tenantId }] });
  // Never reveal which other schools were addressed
  return { ...data, items: data.items.map(({ _id, title, body, createdAt }) => ({ _id, title, body, createdAt })) };
}));
module.exports = router;
