// Runs the real server against a throwaway database with a fake mail transport.
// Usage: TEST_MONGODB_URI=mongodb://127.0.0.1:27017/edvora_test npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const uri = process.env.TEST_MONGODB_URI;

test('super admin features end to end', { skip: !uri && 'TEST_MONGODB_URI not set', timeout: 60000 }, async (t) => {
  assert.match(uri, /test/, 'the database name must contain "test" because it gets dropped');
  const mails = [];
  const mongoose = require('mongoose');
  const bcrypt = require('bcryptjs');
  const jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const Admin = require('../src/models/admin.schema');
  const Tenant = require('../src/models/tenant.schema');
  const boss = await Admin.create({ name: 'Owner', email: 'owner@test.io', password: await bcrypt.hash('Password123', 10), role: 'superadmin' });
  const port = 3999, secret = 'integration-secret';
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'noreply@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '' } });
  t.after(async () => { server.kill(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => {
      mails.push(...String(d).split('\n').filter((line) => line.startsWith('MAIL ')));
      if (String(d).includes('running on port')) resolve();
    });
    server.stderr.resume();
    server.on('exit', () => reject(new Error('server exited')));
  });

  const sign = (claims) => jwt.sign(claims, secret, { expiresIn: '1h' });
  const owner = sign({ id: boss.id, role: 'superadmin' });
  const call = async (method, url, { token = owner, body, slug } = {}) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...(slug && { 'X-Tenant-Slug': slug }) } });
    return { status: res.status, ...(await res.json()) };
  };
  const register = async (slug) => (await call('POST', '/tenants/register', { token: null, body: { name: slug, contactEmail: `${slug}@test.io`, requestedSlug: slug, adminName: 'Head', adminPassword: 'Password123' } })).tenant.id;
  const alpha = await register('alpha'), beta = await register('beta');
  const headOf = async (tenant, slug) => sign({ id: (await Admin.findOne({ tenant })).id, email: `${slug}@test.io`, role: 'admin', tenantId: tenant });
  const head = await headOf(alpha, 'alpha');

  await t.test('only real super admins get in', async () => {
    const fakes = [sign({ id: boss.id, role: 'superadmin', tenantId: alpha }), sign({ id: String(new mongoose.Types.ObjectId()), role: 'superadmin' }), head];
    for (const url of ['/platform/charts', '/platform/audit', '/platform/plans', `/platform/schools/${alpha}`, '/tenants/platform', '/tenants/platform/stats']) {
      assert.equal((await call('GET', url, { token: null })).status, 401, url);
      for (const token of fakes) assert.equal((await call('GET', url, { token })).status, 403, url);
    }
    assert.equal((await call('PATCH', `/tenants/platform/${alpha}/status`, { token: head, body: { status: 'active' } })).status, 403);
    await Admin.updateOne({ _id: boss._id }, { isActive: false });
    assert.equal((await call('GET', '/platform/charts')).status, 403, 'deactivated owner');
    await Admin.updateOne({ _id: boss._id }, { isActive: true });
  });

  const act = (id, action, reason) => call('PATCH', `/tenants/platform/${id}/status`, { body: { status: { approve: 'active', reactivate: 'active', reject: 'rejected', suspend: 'suspended' }[action], reason } });
  await t.test('approve, reject, suspend, reactivate with email', async () => {
    assert.equal((await act(beta, 'reject')).status, 400);
    const before = mails.length;
    const rejected = await act(beta, 'reject', 'Missing registration number');
    assert.equal(rejected.tenant.status, 'rejected');
    assert.equal(rejected.emailSent, true);
    assert.match(mails.slice(before).join('\n'), /Missing registration/);
    assert.equal((await act(alpha, 'approve')).tenant.status, 'active');
    assert.equal((await act(alpha, 'approve')).status, 409, 'already active');
    assert.equal((await act(alpha, 'suspend', 'Unpaid')).tenant.status, 'suspended');
    assert.equal((await act(alpha, 'reactivate')).tenant.status, 'active');
    assert.equal((await call('PATCH', `/tenants/platform/${alpha}/status`, { body: { status: 'pending' } })).status, 400);
  });

  await t.test('search, filters, pagination', async () => {
    assert.equal((await call('GET', '/tenants/platform?search=alp')).tenants.length, 1);
    assert.equal((await call('GET', '/tenants/platform?status=rejected')).tenants[0].slug, 'beta');
    assert.equal((await call('GET', '/tenants/platform?plan=premium')).tenants.length, 0);
    assert.equal((await call('GET', '/tenants/platform?limit=1&page=2')).pagination.pages, 2);
  });

  await t.test('plans, trials, payments, overdue, charts', async () => {
    assert.equal((await call('PUT', '/platform/plans/basic', { body: { price: 15000, studentLimit: 300 } })).plan.priceMinor, 1500000);
    assert.equal((await call('PUT', '/platform/plans/basic', { body: { price: -1, studentLimit: 1 } })).status, 400);
    const extended = await call('POST', `/platform/schools/${alpha}/trial`, { body: { days: 10 } });
    assert.ok(new Date(extended.subscription.trialEndsAt) - Date.now() > 39 * 86400000);
    await mongoose.connection.collection('subscriptions').updateOne({ tenant: new mongoose.Types.ObjectId(alpha) }, { $set: { trialEndsAt: new Date(Date.now() - 86400000) } });
    assert.equal((await call('GET', '/platform/overdue')).total, 1);
    assert.equal((await call('GET', '/tenants/platform?billing=overdue')).tenants.length, 1);
    assert.equal((await call('POST', `/platform/schools/${alpha}/reminder`, { body: {} })).emailSent, true);
    const body = { plan: 'basic', months: 2, amount: 30000, method: 'bank_transfer', reference: 'TRF-1' };
    assert.equal((await call('POST', `/platform/schools/${alpha}/payments`, { body })).status, 200);
    assert.equal((await call('POST', `/platform/schools/${alpha}/payments`, { body })).status, 409);
    const first = await call('GET', `/platform/schools/${alpha}`);
    await call('POST', `/platform/schools/${alpha}/payments`, { body: { ...body, reference: 'TRF-2' } });
    const second = await call('GET', `/platform/schools/${alpha}`);
    assert.ok(new Date(second.subscription.currentPeriodEndsAt) - new Date(first.subscription.currentPeriodEndsAt) > 55 * 86400000, 'early renewal stacks');
    assert.equal(second.subscription.limits.students, 300);
    assert.equal((await call('GET', '/platform/overdue')).total, 0);
    await mongoose.connection.collection('payments').insertOne({ tenant: new mongoose.Types.ObjectId(alpha), status: 'successful', currency: 'NGN', amountMinor: 999999, paidAt: new Date(), createdAt: new Date() });
    const charts = await call('GET', '/platform/charts');
    assert.equal(charts.revenueMinor.at(-1), 6000000, 'school fees are not platform revenue');
    assert.equal(charts.schools.at(-1), 2);
  });

  await t.test('details and users never expose passwords', async () => {
    const d = await call('GET', `/platform/schools/${alpha}`);
    assert.equal(d.payments.length, 2);
    assert.ok(d.activity.length);
    const users = await call('GET', `/platform/schools/${alpha}/users?type=admins`);
    assert.equal(users.items.length, 1);
    assert.equal(users.items[0].password, undefined);
    assert.equal((await call('GET', `/platform/schools/${alpha}/users?type=__proto__`)).status, 400);
  });

  await t.test('tickets stay inside their school', async () => {
    const made = await call('POST', '/helpdesk/tickets', { token: head, slug: 'alpha', body: { subject: 'Help', message: 'Cannot upload' } });
    const id = made.ticket._id;
    await act(beta, 'approve');
    const other = await headOf(beta, 'beta');
    assert.equal((await call('POST', `/helpdesk/tickets/${id}/reply`, { token: other, slug: 'beta', body: { message: 'peek' } })).status, 404);
    assert.equal((await call('GET', '/helpdesk/tickets', { token: other, slug: 'alpha' })).status, 403);
    const reply = await call('PATCH', `/platform/tickets/${id}`, { body: { reply: 'Try again', status: 'resolved' } });
    assert.equal(reply.ticket.status, 'resolved');
    const back = await call('POST', `/helpdesk/tickets/${id}/reply`, { token: head, slug: 'alpha', body: { message: 'Still broken' } });
    assert.equal(back.ticket.status, 'open');
  });

  await t.test('announcements to selected and all', async () => {
    const one = await call('POST', '/platform/announcements', { body: { title: 'Only alpha', body: 'Hi', audience: 'selected', tenants: [alpha] } });
    assert.equal(one.announcement.email.sent, 1);
    assert.equal((await call('POST', '/platform/announcements', { body: { title: 'x', body: 'y', audience: 'selected', tenants: [] } })).status, 400);
    assert.equal((await call('POST', '/platform/announcements', { body: { title: 'Everyone', body: 'Hi', audience: 'all' } })).announcement.email.sent, 2);
    const seen = await call('GET', '/helpdesk/announcements', { token: await headOf(beta, 'beta'), slug: 'beta' });
    assert.deepEqual(seen.items.map((a) => a.title), ['Everyone']);
    assert.equal(seen.items[0].tenants, undefined);
  });

  await t.test('audit log records actions', async () => {
    const actions = (await call('GET', '/platform/audit')).items.map((a) => a.action);
    for (const name of ['school.approve', 'school.reject', 'school.suspend', 'plan.save', 'payment.record', 'announcement.send', 'ticket.update']) assert.ok(actions.includes(name), name);
    assert.ok((await Tenant.findById(alpha)).status === 'active');
  });
});
