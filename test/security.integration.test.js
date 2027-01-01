// Two-step sign-in, ending other sessions, student extras, exam settings, WhatsApp and retention.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const path = require('node:path');

const base = process.env.TEST_MONGODB_URI;

test('security, student extras and alerts end to end', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 90000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_security`;
  const mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (n) => require(`../src/models/${n}.schema`);
  const sent = [];
  const whatsapp = http.createServer((req, res) => { let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => { sent.push(JSON.parse(body)); res.end('{}'); }); });
  await new Promise((r) => whatsapp.listen(0, '127.0.0.1', r));
  const port = 3987, secret = 'security-secret', mails = [];
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'n@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '', CRON_SECRET: 'cron-value', WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1', WHATSAPP_TEMPLATE: 'school_alert', WHATSAPP_API_URL: `http://127.0.0.1:${whatsapp.address().port}` } });
  t.after(async () => { server.kill(); whatsapp.close(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => { mails.push(...String(d).split('\n').filter((l) => l.startsWith('MAIL '))); if (String(d).includes('running on port')) resolve(); }); server.stderr.resume(); server.on('exit', () => reject(new Error('server exited'))); });

  const school = await m('tenant').create({ name: 'Bethel College', slug: 'bethel', contactEmail: 'a@test.io', status: 'active' });
  await m('subscription').create({ tenant: school._id, plan: 'basic', status: 'active', currentPeriodEndsAt: new Date(Date.now() + 864e5) });
  const head = await m('admin').create({ tenant: school._id, name: 'Head', email: 'h@test.io', password: await bcrypt.hash('Password123', 4), role: 'admin' });
  const ada = (await mongoose.connection.collection('students').insertOne({ tenant: school._id, Firstname: 'Ada', Lastname: 'Obi', studentId: 'BET1', email: 'ada@test.io', phone: '08031234567' })).insertedId;
  const old = Math.floor(Date.now() / 1000) - 60;
  const tokens = { head: jwt.sign({ id: head.id, role: 'admin', tenantId: school.id, iat: old }, secret), ada: jwt.sign({ id: String(ada), role: 'student', tenantId: school.id, iat: old }, secret) };
  const call = async (token, method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Tenant-Slug': 'bethel', ...(token && { Authorization: `Bearer ${tokens[token] || token}` }) } });
    return { status: res.status, ...(await res.json()) };
  };
  const login = () => call(null, 'POST', '/admin/login', { email: 'h@test.io', password: 'Password123' });

  await t.test('two-step sign-in holds the token until the code is right', async () => {
    assert.ok((await login()).token);
    assert.equal((await call('head', 'PUT', '/account/security', { twoFactor: true, password: 'wrong' })).status, 400);
    assert.equal((await call('head', 'PUT', '/account/security', { twoFactor: true, password: 'Password123' })).twoFactor, true);
    const held = await login();
    assert.equal(held.token, undefined);
    assert.equal(held.twoFactorRequired, true);
    const code = mails.at(-1).match(/<strong>(\d{6})/)[1];
    assert.equal((await call(null, 'POST', '/account/verify-2fa', { challenge: held.challenge, code: '000000' })).status, 400);
    assert.ok((await call(null, 'POST', '/account/verify-2fa', { challenge: held.challenge, code })).token);
    assert.equal((await call(null, 'POST', '/account/verify-2fa', { challenge: held.challenge, code })).status, 400);
  });

  await t.test('a password change or sign-out ends older sessions', async () => {
    assert.equal((await call('head', 'GET', '/account/security')).status, 200);
    await m('admin').updateOne({ _id: head._id }, { password: await bcrypt.hash('Another123', 4) });
    assert.equal((await call('head', 'GET', '/account/security')).status, 401);
    assert.equal((await call('ada', 'POST', '/account/sign-out-everywhere')).status, 200);
    assert.equal((await call('ada', 'GET', '/tools/id-card')).status, 401);
    tokens.ada = jwt.sign({ id: String(ada), role: 'student', tenantId: school.id, iat: Math.floor(Date.now() / 1000) + 2 }, secret);
    tokens.head = jwt.sign({ id: head.id, role: 'admin', tenantId: school.id, iat: Math.floor(Date.now() / 1000) + 2 }, secret);
  });

  await t.test('photo, ID card and WhatsApp alerts with consent', async () => {
    assert.equal((await call('ada', 'PUT', '/tools/photo', { photo: 'data:text/html;base64,AAAA' })).status, 400);
    await call('ada', 'PUT', '/tools/photo', { photo: 'data:image/jpeg;base64,/9j/AAAA' });
    assert.ok((await call('ada', 'GET', '/tools/id-card')).student.photo);
    const bill = { description: 'Levy', amount: 100, preview: false };
    await call('head', 'POST', '/payments/invoices/bulk', bill);
    assert.equal(sent.length, 0, 'no message without consent');
    await call('ada', 'PUT', '/tools/whatsapp', { on: true });
    await call('head', 'POST', '/payments/invoices/bulk', { ...bill, description: 'Lab fee' });
    assert.equal(sent[0].to, '2348031234567');
    assert.equal(sent[0].template.name, 'school_alert');
  });

  await t.test('exam dates can be edited and must make sense', async () => {
    const exam = (await mongoose.connection.collection('exams').insertOne({ tenant: school._id, offering: new mongoose.Types.ObjectId(), title: 'T', maxScore: 1, durationMinutes: 10, status: 'draft', createdBy: head._id, startsAt: new Date(), endsAt: new Date(Date.now() + 3600000) })).insertedId;
    assert.equal((await call('head', 'PATCH', `/exams/${exam}`, { endsAt: new Date(Date.now() - 864e5) })).status, 400);
    const saved = await call('head', 'PATCH', `/exams/${exam}`, { durationMinutes: 45, shuffle: true });
    assert.deepEqual([saved.durationMinutes, saved.shuffle], [45, true]);
  });

  await t.test('old rejected documents are removed only on the protected schedule', async () => {
    const rows = mongoose.connection.collection('applications');
    await call('head', 'PUT', '/tools/retention', { months: 6 });
    const longAgo = new Date(Date.now() - 400 * 864e5);
    for (const status of ['Rejected', 'Accepted']) await rows.insertOne({ tenant: school._id, email: `${status}@test.io`, studentId: status, status, updatedAt: longAgo, documents: [{ type: 'waecResult', key: 'k', provider: 'none' }] });
    assert.equal((await call('head', 'GET', '/tools/retention')).waiting, 1);
    assert.equal((await call(null, 'POST', '/tools/cron/retention')).status, 401);
    const result = await call('cron-value', 'POST', '/tools/cron/retention');
    assert.equal(result.status, 200);
    assert.equal((await rows.findOne({ status: 'Accepted' })).documents.length, 1);
    assert.equal(result.applications + result.failed, 1);
  });
});
