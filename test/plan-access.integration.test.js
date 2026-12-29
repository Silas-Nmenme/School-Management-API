// A trial school pays by transfer; confirmation lifts every trial limit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const base = process.env.TEST_MONGODB_URI;

test('plan payment lifts trial limits', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 60000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_plans`;
  const mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (n) => require(`../src/models/${n}.schema`);
  const port = 3994, secret = 'plan-secret', mails = [];
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'n@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '' } });
  t.after(async () => { server.kill(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => { mails.push(...String(d).split('\n').filter((l) => l.startsWith('MAIL '))); if (String(d).includes('running on port')) resolve(); }); server.stderr.resume(); server.on('exit', () => reject(new Error('server exited'))); });

  const school = await m('tenant').create({ name: 'Bethel College', slug: 'bethel', contactEmail: 'school@test.io', status: 'active' });
  await m('subscription').create({ tenant: school._id, plan: 'trial', status: 'trial', trialEndsAt: new Date(Date.now() - 1000), limits: { students: 1, staff: 0, courses: 0 }, features: ['lms'] });
  const hash = await bcrypt.hash('Password123', 4);
  const boss = await m('admin').create({ name: 'Owner', email: 'owner@test.io', password: hash, role: 'superadmin' });
  const head = await m('admin').create({ tenant: school._id, name: 'Head', email: 'head@test.io', password: hash, role: 'admin' });
  const sign = (c) => jwt.sign(c, secret, { expiresIn: '1h' });
  const who = { owner: sign({ id: boss.id, role: 'superadmin' }), head: sign({ id: head.id, email: head.email, role: 'admin', tenantId: school.id }) };
  const call = async (as, method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${who[as]}`, ...(as === 'head' && { 'X-Tenant-Slug': 'bethel' }) } });
    return { status: res.status, ...(await res.json()) };
  };
  const newCourse = () => call('head', 'POST', '/academics/courses', {});

  assert.equal((await newCourse()).status, 402, 'expired trial is blocked');
  assert.equal((await call('head', 'GET', '/billing')).status, 200, 'but billing stays open');
  assert.equal((await call('head', 'POST', '/platform/plans/starters')).status, 403);
  assert.equal((await call('owner', 'POST', '/platform/plans/starters')).added, 4);
  assert.equal((await call('owner', 'POST', '/platform/plans/starters')).added, 0);
  await call('owner', 'PUT', '/platform/bank-account', { bankName: 'Test Bank', accountName: 'Edvora', accountNumber: '0123456789' });
  const billing = await call('head', 'GET', '/billing');
  assert.equal(billing.plans.length, 4);
  assert.equal(billing.plans[0].staffLimit, 30);

  const { transfer } = await call('head', 'POST', '/billing/transfers', { plan: 'basic', months: 1, payerName: 'Head', reference: 'T1' });
  assert.match(mails.join(''), /owner@test\.io/, 'owner is told');
  assert.equal((await newCourse()).status, 402, 'nothing unlocks before confirmation');
  assert.equal((await call('owner', 'POST', `/platform/transfers/${transfer._id}/confirm`)).status, 200);

  const sub = await m('subscription').findOne({ tenant: school._id });
  assert.equal(sub.status, 'active');
  assert.deepEqual([sub.limits.students, sub.limits.staff, sub.limits.courses, sub.features.length], [300, 30, 200, 0]);
  const after = await newCourse();
  assert.ok(![402, 403].includes(after.status), `course creation is open (got ${after.status} for an empty form)`);
});
