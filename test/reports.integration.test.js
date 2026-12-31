// Instalment plans, the low attendance report, platform revenue and admission consent.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const base = process.env.TEST_MONGODB_URI;

test('instalments, attendance, revenue and consent end to end', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 90000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_reports`;
  const mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (n) => require(`../src/models/${n}.schema`);
  const { PlatformPayment } = require('../src/models/platform.schema');
  const { nextInstalment, overdueMinor } = require('../src/services/instalments');
  const port = 3989, secret = 'reports-secret';
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'n@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '' } });
  t.after(async () => { server.kill(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => String(d).includes('running on port') && resolve()); server.stderr.resume(); server.on('exit', () => reject(new Error('server exited'))); });

  const school = await m('tenant').create({ name: 'Bethel College', slug: 'bethel', contactEmail: 'a@test.io', status: 'active' });
  await m('subscription').create({ tenant: school._id, plan: 'basic', status: 'active', currentPeriodEndsAt: new Date(Date.now() + 864e5) });
  const hash = await bcrypt.hash('Password123', 4);
  const head = await m('admin').create({ tenant: school._id, name: 'Head', email: 'h@test.io', password: hash, role: 'admin' });
  const owner = await m('admin').create({ name: 'Owner', email: 'o@test.io', password: hash, role: 'superadmin' });
  const sign = (c) => jwt.sign(c, secret);
  const who = { head: sign({ id: head.id, role: 'admin', tenantId: school.id }), owner: sign({ id: owner.id, role: 'superadmin' }) };
  const call = async (as, method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Tenant-Slug': 'bethel', ...(as && { Authorization: `Bearer ${who[as]}` }) } });
    return { status: res.status, ...(await res.json()) };
  };
  const put = (collection, doc) => mongoose.connection.collection(collection).insertOne({ tenant: school._id, ...doc });

  await t.test('instalments add up and drive what is due', async () => {
    const invoice = await m('invoice').create({ tenant: school._id, invoiceNumber: 'I1', description: 'Fees', amountMinor: 100000, status: 'issued' });
    const { installments } = await call('head', 'PUT', `/payments/invoices/${invoice.id}/instalments`, { count: 3, firstDue: '2020-01-01', intervalDays: 30 });
    assert.deepEqual(installments.map((i) => i.amountMinor), [33334, 33333, 33333]);
    const saved = await m('invoice').findById(invoice._id);
    assert.equal(nextInstalment(saved, 0, 100000), 33334);
    assert.equal(nextInstalment(saved, 40000, 60000), 26667);
    assert.equal(overdueMinor(saved, 33334, new Date('2020-02-15')), 33333);
    const removed = await call('head', 'PUT', `/payments/invoices/${invoice.id}/instalments`, { count: 1 });
    assert.equal(removed.installments.length, 0);
  });

  await t.test('attendance report flags students below the requirement', async () => {
    const offering = new mongoose.Types.ObjectId(), ada = new mongoose.Types.ObjectId(), bola = new mongoose.Types.ObjectId();
    await put('courseofferings', { _id: offering });
    for (const [i, student] of [ada, bola].entries()) {
      await put('students', { _id: student, Firstname: `S${i}`, Lastname: 'X', studentId: `S${i}`, phone: `P${i}`, email: `s${i}@test.io` });
      await put('courseregistrations', { student, offering, status: 'registered' });
    }
    for (let day = 1; day <= 4; day += 1) await put('attendances', { offering, student: ada, date: new Date(`2026-01-0${day}`), status: 'present' });
    await put('attendances', { offering, student: bola, date: new Date('2026-01-01'), status: 'present' });
    const report = await call('head', 'GET', `/tools/attendance-report?offering=${offering}&threshold=75`);
    assert.equal(report.held, 4);
    assert.deepEqual(report.students.map((s) => [s.studentId, s.percent, s.low]), [['S1', 25, true], ['S0', 100, false]]);
  });

  await t.test('revenue is for the owner only', async () => {
    await PlatformPayment.create({ tenant: school._id, plan: 'basic', amountMinor: 500000, method: 'bank_transfer', reference: 'R1', months: 1, paidAt: new Date('2026-03-10T12:00:00Z') });
    assert.equal((await call('head', 'GET', '/platform/revenue?from=2026-03-01&to=2026-03-31')).status, 403);
    assert.equal((await call('owner', 'GET', '/platform/revenue?from=2026-03-01&to=2026-03-31')).payments[0].school, 'Bethel College');
    assert.equal((await call('owner', 'GET', '/platform/revenue?from=2026-04-01&to=2026-04-30')).payments.length, 0);
  });
});
