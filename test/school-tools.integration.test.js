// School payment accounts, bulk billing, bulk student upload, notifications, support and logout.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { parseCsv } = require('../src/controller/school-tools.controller');

const base = process.env.TEST_MONGODB_URI;

test('student CSV parser handles quoted fields and rejects malformed quotes', () => {
  assert.deepEqual(parseCsv('firstName,lastName\r\nAda,"Obi, Jr"\r\n'), [
    ['firstName', 'lastName'],
    ['Ada', 'Obi, Jr']
  ]);
  assert.throws(() => parseCsv('firstName,lastName\nAda,"Obi'), { status: 400 });
  assert.throws(() => parseCsv('firstName,lastName\nAda,"Obi"x'), { status: 400 });
});

test('school tools end to end', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 90000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_tools`;
  const mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (n) => require(`../src/models/${n}.schema`);
  const port = 3992, secret = 'tools-secret';
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'n@test.io', EMAIL_PASS: 'x', PAYSTACK_SECRET_KEY: 'sk_test_unused', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '' } });
  t.after(async () => { server.kill(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => String(d).includes('running on port') && resolve()); server.stderr.resume(); server.on('exit', () => reject(new Error('server exited'))); });
  await Promise.all([m('student').init(), m('application').init()]);

  const school = await m('tenant').create({ name: 'Bethel College', slug: 'bethel', contactEmail: 'a@test.io', status: 'active' });
  await m('subscription').create({ tenant: school._id, plan: 'basic', status: 'active', currentPeriodEndsAt: new Date(Date.now() + 864e5), limits: { students: 2 } });
  const hash = await bcrypt.hash('Password123', 4);
  const owner = await m('admin').create({ name: 'Owner', email: 'o@test.io', password: hash, role: 'superadmin' });
  const head = await m('admin').create({ tenant: school._id, name: 'Head', email: 'h@test.io', password: hash, role: 'admin' });
  await m('department').create({ tenant: school._id, departmentId: 'D1', name: 'Computer Science', faculty: (await mongoose.connection.collection('faculties').insertOne({ tenant: school._id, name: 'Science', facultyId: 'F1' })).insertedId });
  const sign = (c) => jwt.sign(c, secret, { expiresIn: '1h' });
  const who = { owner: sign({ id: owner.id, role: 'superadmin' }), head: sign({ id: head.id, email: head.email, role: 'admin', tenantId: school.id }) };
  const call = async (as, method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Tenant-Slug': 'bethel', ...(as && { Authorization: `Bearer ${who[as]}` }) } });
    return { status: res.status, ...(await res.json()) };
  };

  await t.test('bulk upload admits students, reports bad rows and respects the plan limit', async () => {
    const csv = 'firstName,lastName,email,phone,age,level,department\nAda,"Obi, Jr",ada@test.io,08010000001,19,100L,Computer Science\nBad,Row,bad@test.io,08010000002,19,100L,Nowhere\nBola,Ade,bola@test.io,08010000003,20,200L,computer science\nChi,Eze,chi@test.io,08010000004,21,100L,Computer Science';
    const preview = await call('head', 'POST', '/tools/students/import', { csv, preview: true });
    assert.equal(preview.valid.length, 2, JSON.stringify(preview));
    assert.equal(preview.failed.length, 2, JSON.stringify(preview));
    assert.equal(await m('application').countDocuments(), 0, 'preview creates no applications');
    assert.equal((await call('head', 'POST', '/tools/students/import', { csv: 'firstName,lastName,email,phone,age,level,department\n"Ada,Test,ada2@test.io,08010000005,19,100L,Computer Science', preview: true })).status, 400);
    const result = await call('head', 'POST', '/tools/students/import', { csv });
    assert.equal(result.created?.length, 2, JSON.stringify(result));
    assert.match(result.created[0].studentId, /^BET\d{6}$/);
    assert.match(result.failed[0].reason, /Department not found/);
    assert.match(result.failed[1].reason, /plan allows 2 students/);
    assert.equal(await m('application').countDocuments(), 2, 'failed rows leave nothing behind');
    assert.equal((await call(null, 'POST', '/tools/students/import', { csv })).status, 401);
    assert.equal((await call('head', 'POST', '/tools/students/import', { csv: 'firstName,lastName,email,phone,age,level,department\nAda,Test,ada2@test.io,08010000005,0,100L,Computer Science', preview: true })).failed[0].reason, 'Age must be a whole number from 1 to 120');

    await m('student').updateOne({ email: 'ada@test.io' }, { $set: { Firstname: '=SUM(1,1)' } });
    const exported = await fetch(`http://127.0.0.1:${port}/api/tools/students/export`, { headers: { 'X-Tenant-Slug': 'bethel', Authorization: `Bearer ${who.head}` } });
    assert.equal(exported.status, 200);
    assert.match(exported.headers.get('content-disposition'), /attachment; filename="students\.csv"/);
    const exportedCsv = await exported.text();
    assert.match(exportedCsv, /studentId.*firstName/);
    assert.match(exportedCsv, /'=SUM\(1,1\)/, 'spreadsheet formulas are escaped');
    assert.doesNotMatch(exportedCsv, /Password123|mustChangePassword|password/i);
  });

  const ada = await m('student').findOne({ email: 'ada@test.io' });
  who.ada = sign({ id: ada.id, role: 'student', tenantId: school.id });

  await t.test('bulk billing previews, bills once and notifies', async () => {
    const bill = { description: 'Tuition 2026', amount: 1000, level: '100L' };
    const preview = await call('head', 'POST', '/payments/invoices/bulk', bill);
    assert.equal(preview.toBill, 1);
    assert.equal(await m('invoice').countDocuments(), 0, 'preview creates nothing');
    assert.equal((await call('head', 'POST', '/payments/invoices/bulk', { ...bill, preview: false })).toBill, 1);
    assert.equal((await call('head', 'POST', '/payments/invoices/bulk', { ...bill, preview: false })).status, 409);
    assert.equal((await call('ada', 'POST', '/payments/invoices/bulk', bill)).status, 403);
    assert.equal((await call('ada', 'GET', '/tools/notifications')).unread, 1);
    await call('ada', 'POST', '/tools/notifications/read', {});
    assert.equal((await call('ada', 'GET', '/tools/notifications')).unread, 0);
    assert.equal((await call('ada', 'GET', '/tools/students/export')).status, 403);
  });

  await t.test('online fees need the school\'s own payment account', async () => {
    const invoice = await m('invoice').findOne({ student: ada._id });
    const refused = await call('ada', 'POST', '/payments/initialize', { invoiceId: invoice.id, provider: 'paystack' });
    assert.equal(refused.status, 409);
    assert.match(refused.message, /bank transfer/);
    assert.equal((await call('head', 'PUT', `/platform/schools/${school.id}/gateway`, { paystackSubaccount: 'ACCT_x' })).status, 403);
    assert.equal((await call('owner', 'PUT', `/platform/schools/${school.id}/gateway`, { paystackSubaccount: 'ACCT_x' })).gateway.paystackSubaccount, 'ACCT_x');
  });

  await t.test('support request and logout work', async () => {
    const sent = await call('ada', 'POST', '/students/support', { subject: 'Portal', message: 'Help please' });
    assert.ok(sent.status < 300, `${sent.status} ${sent.message}`);
    assert.equal((await call('ada', 'POST', '/students/logout')).status, 200);
  });
});
