// Bursar, registrar and exams officer permissions, password reset for every role, and the school logo.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const base = process.env.TEST_MONGODB_URI;

test('roles, password reset and logo end to end', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 90000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_account`;
  const mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (n) => require(`../src/models/${n}.schema`);
  const port = 3990, secret = 'account-secret', mails = [];
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'n@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '' } });
  t.after(async () => { server.kill(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => { mails.push(...String(d).split('\n').filter((l) => l.startsWith('MAIL '))); if (String(d).includes('running on port')) resolve(); }); server.stderr.resume(); server.on('exit', () => reject(new Error('server exited'))); });

  const school = await m('tenant').create({ name: 'Bethel College', slug: 'bethel', contactEmail: 'a@test.io', status: 'active' });
  await m('subscription').create({ tenant: school._id, plan: 'basic', status: 'active', currentPeriodEndsAt: new Date(Date.now() + 864e5) });
  const hash = await bcrypt.hash('Password123', 4);
  const head = await m('admin').create({ tenant: school._id, name: 'Head', email: 'h@test.io', password: hash, role: 'admin' });
  await m('admin').create({ name: 'Owner', email: 'o@test.io', password: hash, role: 'superadmin' });
  await m('staff').create({ tenant: school._id, firstName: 'Ray', lastName: 'Gist', email: 'reg@test.io', phone: '1', password: hash, role: 'registrar', department: 'Office' });
  await mongoose.connection.collection('students').insertOne({ tenant: school._id, Firstname: 'Ada', email: 'ada@test.io', studentId: 'S1', password: hash, mustChangePassword: true });
  const sign = (role) => jwt.sign({ id: role === 'admin' ? head.id : String(new mongoose.Types.ObjectId()), email: `${role}@test.io`, role, tenantId: school.id }, secret);
  const call = async (role, method, url, body, slug = 'bethel') => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...(slug && { 'X-Tenant-Slug': slug }), ...(role && { Authorization: `Bearer ${sign(role)}` }) } });
    return { status: res.status, ...(await res.json().catch(() => ({}))) };
  };

  await t.test('each office reaches its own work and nothing more', async () => {
    const access = async (role, url) => ![401, 403].includes((await call(role, 'GET', url)).status);
    const table = {
      '/admin/applications': ['registrar'],
      '/admin/get-all-staff': [],
      '/desk/results/pending': ['exam_officer'],
      '/tools/debtors': ['finance'],
      '/payments/invoices': ['finance'],
      '/academics/registrations': ['registrar', 'exam_officer'],
      // Published exam dates are visible to any signed-in staff member
      '/exams': ['finance', 'registrar', 'exam_officer']
    };
    for (const [url, allowed] of Object.entries(table)) {
      for (const role of ['finance', 'registrar', 'exam_officer']) assert.equal(await access(role, url), allowed.includes(role), `${role} ${url}`);
      assert.equal(await access('admin', url), true, `admin ${url}`);
    }
  });

  const forgot = (accountType, email, slug) => call(null, 'POST', '/account/forgot-password', { accountType, email }, slug);
  const lastCode = () => mails.at(-1).match(/<strong>(\d{6})/)[1];
  await t.test('password reset works for every role', async () => {
    for (const [type, email, model, slug] of [['student', 'ada@test.io', 'student'], ['staff', 'reg@test.io', 'staff'], ['admin', 'h@test.io', 'admin'], ['owner', 'o@test.io', 'admin', '']]) {
      assert.equal((await forgot(type, email, slug ?? 'bethel')).status, 200);
      const body = { accountType: type, email, code: lastCode(), newPassword: `New-${type}-pass` };
      assert.equal((await call(null, 'POST', '/account/reset-password', body, slug ?? 'bethel')).status, 200, type);
      const user = await m(model).findOne({ email }).lean();
      assert.ok(await bcrypt.compare(body.newPassword, user.password), type);
      assert.equal((await call(null, 'POST', '/account/reset-password', body, slug ?? 'bethel')).status, 400, 'a code works once');
    }
    assert.equal((await m('student').findOne({ email: 'ada@test.io' })).mustChangePassword, false);
    const before = mails.length;
    assert.equal((await forgot('student', 'nobody@test.io')).status, 200);
    assert.equal(mails.length, before, 'unknown accounts get no email and the same answer');
  });

  await t.test('logo is admin only and must be a small picture', async () => {
    const logo = 'data:image/png;base64,iVBORw0KGgo=';
    assert.equal((await call('registrar', 'PUT', '/tools/logo', { logo })).status, 403);
    assert.equal((await call('admin', 'PUT', '/tools/logo', { logo: 'data:image/svg+xml;base64,AAAA' })).status, 400);
    assert.equal((await call('admin', 'PUT', '/tools/logo', { logo })).status, 200);
    assert.equal((await m('tenant').findById(school._id)).logoUrl, logo);
  });
});
