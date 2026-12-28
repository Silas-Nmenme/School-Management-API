// Bank transfers, sample curriculum and exams access, against a throwaway database.
// Usage: TEST_MONGODB_URI=mongodb://127.0.0.1:27017/edvora_test npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const base = process.env.TEST_MONGODB_URI;

test('bank transfers and curriculum end to end', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 90000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_billing`; // own database, so test files can run side by side
  const mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (name) => require(`../src/models/${name}.schema`);
  const Tenant = m('tenant'), Admin = m('admin'), Student = m('student'), Invoice = m('invoice'), Department = m('department'), Subscription = m('subscription');
  const { PlatformPayment } = require('../src/models/platform.schema');
  const port = 3997, secret = 'billing-secret', mails = [];
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'noreply@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '' } });
  t.after(async () => { server.kill(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => { mails.push(...String(d).split('\n').filter((l) => l.startsWith('MAIL '))); if (String(d).includes('running on port')) resolve(); });
    server.stderr.resume();
    server.on('exit', () => reject(new Error('server exited')));
  });

  const school = await Tenant.create({ name: 'Alpha', slug: 'alpha', contactEmail: 'a@test.io', status: 'active' });
  const other = await Tenant.create({ name: 'Beta', slug: 'beta', contactEmail: 'b@test.io', status: 'active' });
  for (const s of [school, other]) await Subscription.create({ tenant: s._id, plan: 'trial', status: 'trial', trialEndsAt: new Date(Date.now() + 864e5) });
  const hash = await bcrypt.hash('Password123', 4);
  const boss = await Admin.create({ name: 'Owner', email: 'o@test.io', password: hash, role: 'superadmin' });
  const head = await Admin.create({ tenant: school._id, name: 'Head', email: 'h@test.io', password: hash, role: 'admin' });
  const otherHead = await Admin.create({ tenant: other._id, name: 'Head2', email: 'h2@test.io', password: hash, role: 'admin' });
  const student = await Student.collection.insertOne({ tenant: school._id, Firstname: 'Ada', Lastname: 'Obi', email: 'ada@test.io', studentId: 'S1' });
  const invoice = await Invoice.create({ tenant: school._id, student: student.insertedId, invoiceNumber: 'INV-1', description: 'Tuition', amountMinor: 5000000, status: 'issued' });
  const sign = (c) => jwt.sign(c, secret, { expiresIn: '1h' });
  const who = {
    owner: [sign({ id: boss.id, role: 'superadmin' })],
    head: [sign({ id: head.id, email: head.email, role: 'admin', tenantId: school.id }), 'alpha'],
    other: [sign({ id: otherHead.id, email: otherHead.email, role: 'admin', tenantId: other.id }), 'beta'],
    finance: [sign({ id: 'finance-1', role: 'finance', tenantId: school.id }), 'alpha'],
    librarian: [sign({ id: 'librarian-1', role: 'librarian', tenantId: school.id }), 'alpha'],
    ada: [sign({ id: String(student.insertedId), role: 'student', tenantId: school.id }), 'alpha']
  };
  const call = async (as, method, url, body) => {
    const [token, slug] = who[as];
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(slug && { 'X-Tenant-Slug': slug }) } });
    return { status: res.status, ...(await res.json()) };
  };
  const bankAccount = { bankName: 'Test Bank', accountName: 'Alpha College', accountNumber: '0123456789' };
  const transfer = (reference, amount = 20000) => call('ada', 'POST', `/payments/invoices/${invoice.id}/transfer`, { amount, paidOn: new Date().toISOString().slice(0, 10), payerName: 'Ada Obi', reference });

  await t.test('finance staff can list invoice recipients and issue invoices', async () => {
    assert.equal((await call('finance', 'GET', '/admin/get-all-students')).status, 403);

    const directory = await call('finance', 'GET', '/payments/students');
    assert.equal(directory.status, 200);
    assert.equal(directory.students.length, 1);
    assert.equal(String(directory.students[0]._id), String(student.insertedId));
    assert.equal(directory.students[0].email, 'ada@test.io');
    assert.equal(directory.students[0].phone, undefined);

    const created = await call('finance', 'POST', '/payments/invoices', {
      student: String(student.insertedId),
      description: 'Tuition',
      amountMinor: 2500000
    });
    assert.equal(created.status, 201);
    assert.equal((await call('librarian', 'GET', '/payments/students')).status, 403);
  });

  await t.test('bank account: admin only to change, shown to students', async () => {
    assert.equal((await transfer('early')).status, 409);
    assert.equal((await call('ada', 'PUT', '/payments/bank-account', bankAccount)).status, 403);
    assert.equal((await call('head', 'PUT', '/payments/bank-account', { ...bankAccount, accountNumber: '12' })).status, 400);
    assert.equal((await call('head', 'PUT', '/payments/bank-account', bankAccount)).status, 200);
    assert.equal((await call('ada', 'GET', '/payments/bank-account')).bankAccount.accountNumber, '0123456789');
    assert.equal((await call('ada', 'GET', `/payments/invoices/${invoice.id}/receipt`)).school.bankAccount.bankName, 'Test Bank');
    assert.equal((await (await fetch(`http://127.0.0.1:${port}/api/tenants/alpha`)).json()).tenant.bankAccount, undefined);
  });

  await t.test('school fee transfer: submit, confirm once, email student', async () => {
    assert.equal((await transfer('R0', 60000)).status, 400);
    const sent = await transfer('R1');
    assert.equal(sent.payment.status, 'pending');
    assert.equal((await transfer('R2')).status, 409, 'one at a time');
    assert.equal((await Invoice.findById(invoice._id)).status, 'issued', 'unconfirmed money does not count');
    assert.equal((await call('ada', 'POST', `/payments/transfers/${sent.payment._id}/confirm`)).status, 403);
    assert.equal((await call('other', 'POST', `/payments/transfers/${sent.payment._id}/confirm`)).status, 404);
    const before = mails.length;
    const done = await call('head', 'POST', `/payments/transfers/${sent.payment._id}/confirm`);
    assert.equal(done.emailSent, true);
    assert.match(mails.slice(before).join(''), /ada@test\.io.*confirmed/);
    assert.equal((await Invoice.findById(invoice._id)).status, 'partially_paid');
    assert.equal((await call('head', 'POST', `/payments/transfers/${sent.payment._id}/confirm`)).status, 404);
    const rest = await transfer('R3', 30000);
    assert.equal((await call('head', 'POST', `/payments/transfers/${rest.payment._id}/reject`, {})).status, 400);
    assert.equal((await call('head', 'POST', `/payments/transfers/${rest.payment._id}/reject`, { reason: 'Not received' })).payment.status, 'cancelled');
    const retry = await transfer('R4', 30000);
    await call('head', 'POST', `/payments/transfers/${retry.payment._id}/confirm`);
    assert.equal((await Invoice.findById(invoice._id)).status, 'paid');
  });

  await t.test('plan transfer: price fixed by server, super admin confirms', async () => {
    await call('owner', 'PUT', '/platform/plans/basic', { price: 15000, studentLimit: 300 });
    await call('owner', 'PUT', '/platform/bank-account', { ...bankAccount, accountName: 'Edvora' });
    assert.equal((await call('head', 'GET', '/billing')).bankAccount.accountName, 'Edvora');
    const sent = await call('head', 'POST', '/billing/transfers', { plan: 'basic', months: 2, amountMinor: 1, payerName: 'Head', reference: 'P1' });
    assert.equal(sent.transfer.amountMinor, 3000000);
    assert.equal((await call('head', 'POST', `/platform/transfers/${sent.transfer._id}/confirm`)).status, 403);
    assert.equal((await call('owner', 'POST', `/platform/transfers/${sent.transfer._id}/confirm`)).emailSent, true);
    assert.equal((await call('owner', 'POST', `/platform/transfers/${sent.transfer._id}/confirm`)).status, 409);
    assert.equal(await PlatformPayment.countDocuments(), 1);
    assert.equal((await Subscription.findOne({ tenant: school._id })).status, 'active');
  });

  await t.test('sample courses for each department, level and semester', async () => {
    assert.equal((await call('head', 'POST', '/academics/seed-curriculum', {})).status, 409);
    const faculty = new mongoose.Types.ObjectId();
    for (const [departmentId, name] of [['DEPT0001', 'Computer Science'], ['DEPT0002', 'Chemical Sciences']]) await Department.create({ tenant: school._id, departmentId, name, faculty });
    const first = await call('head', 'POST', '/academics/seed-curriculum', {});
    assert.equal(first.status, 200, first.message);
    assert.equal(first.coursesCreated, 48);
    assert.equal(first.offeringsCreated, 48);
    const again = await call('head', 'POST', '/academics/seed-curriculum', {});
    assert.equal(again.coursesCreated + again.offeringsCreated, 0);
    assert.equal((await call('ada', 'POST', '/academics/seed-curriculum', {})).status, 403);
    assert.equal((await call('ada', 'GET', '/exams')).status, 200, 'exams are not locked for schools with no feature list');
  });

  await t.test('student registers, is approved, then sees the published exam', async () => {
    const dept = await Department.findOne({ name: 'Computer Science' });
    await mongoose.connection.collection('applications').insertOne({ tenant: school._id, email: 'ada@test.io', status: 'Accepted', departmentId: dept._id, facultyId: dept.faculty, course: 'Computer Science', admissionLevel: '100L' });
    const { offerings } = await call('ada', 'GET', '/academics/offerings');
    assert.equal(offerings.length, 6);
    const { registration } = await call('ada', 'POST', '/academics/registrations', { offering: offerings[0]._id });
    assert.equal(registration.status, 'pending');
    assert.equal((await call('head', 'PATCH', `/academics/registrations/${registration._id}/approve`)).status, 200);
    const made = await call('head', 'POST', '/exams', { offering: offerings[0]._id, title: 'Test exam', startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600000), durationMinutes: 30, maxScore: 70, status: 'published' });
    assert.equal(made.status, 201, made.message);
    assert.equal((await call('ada', 'GET', '/exams')).exams.length, 1);
  });
});
