// Programme linking, student IDs, self-marked attendance and privacy, against a throwaway database.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const base = process.env.TEST_MONGODB_URI;

test('admission to attendance end to end', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 90000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_attendance`;
  const mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (n) => require(`../src/models/${n}.schema`);
  const port = 3995, secret = 'att-secret';
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'n@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '' } });
  t.after(async () => { server.kill(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => String(d).includes('running on port') && resolve()); server.stderr.resume(); server.on('exit', () => reject(new Error('server exited'))); });

  const school = await m('tenant').create({ name: 'Bethel College', slug: 'bethel', contactEmail: 'a@test.io', status: 'active' });
  await m('subscription').create({ tenant: school._id, plan: 'trial', status: 'trial', trialEndsAt: new Date(Date.now() + 864e5) });
  const head = await m('admin').create({ tenant: school._id, name: 'Head', email: 'h@test.io', password: await bcrypt.hash('Password123', 4), role: 'admin' });
  const faculty = new mongoose.Types.ObjectId();
  const department = await m('department').create({ tenant: school._id, departmentId: 'DEPT0009', name: 'Department of Environmental Management', faculty });
  // Two unrelated programmes reproduce the "not linked" dead end
  for (const name of ['Urban Planning', 'Geography']) await m('programme').create({ tenant: school._id, faculty, department: department._id, name, code: name.slice(0, 3), level: 'undergraduate', durationSemesters: 8 });
  const sign = (c) => jwt.sign(c, secret, { expiresIn: '1h' });
  const tokens = { head: sign({ id: head.id, email: head.email, role: 'admin', tenantId: school.id }) };
  const call = async (as, method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[as]}`, 'X-Tenant-Slug': 'bethel' } });
    return { status: res.status, ...(await res.json()) };
  };
  const addStudent = async (key, email) => {
    const doc = await m('student').collection.insertOne({ tenant: school._id, Firstname: key, Lastname: 'Obi', email, studentId: key, currentLevel: '100L' });
    await mongoose.connection.collection('applications').insertOne({ tenant: school._id, email, status: 'Accepted', departmentId: department._id, facultyId: faculty, course: 'B.Sc Environmental Management', admissionLevel: '100L' });
    tokens[key] = sign({ id: String(doc.insertedId), role: 'student', tenantId: school.id });
    return doc.insertedId;
  };
  const ada = await addStudent('ada', 'ada@test.io');
  await addStudent('bola', 'bola@test.io');

  await t.test('student ID uses the school name', async () => {
    const { generateStudentId } = require('../src/services/student-id');
    assert.match(await generateStudentId({ tenant: school, tenantId: school._id }), /^BET\d{6}$/);
  });

  let offering;
  await t.test('generating courses links the admitted programme', async () => {
    assert.match((await call('ada', 'GET', '/academics/offerings')).message, /not linked/);
    assert.equal((await call('head', 'POST', '/academics/seed-curriculum', {})).status, 200);
    const { offerings } = await call('ada', 'GET', '/academics/offerings');
    assert.equal(offerings.length, 6);
    offering = offerings[0]._id;
  });

  await t.test('only registered students mark themselves, and only while open', async () => {
    const { registration } = await call('ada', 'POST', '/academics/registrations', { offering });
    await call('head', 'PATCH', `/academics/registrations/${registration._id}/approve`);
    assert.equal((await call('ada', 'POST', '/lms/attendance/sessions', { offering })).status, 403);
    const { session } = await call('head', 'POST', '/lms/attendance/sessions', { offering, requireCode: true });
    const seen = await call('ada', 'GET', '/lms/attendance/courses');
    assert.equal(seen.courses[0].session.classCode, undefined, 'students never receive the code');
    const url = `/lms/attendance/sessions/${session._id}/mark`;
    assert.equal((await call('bola', 'POST', url, { code: session.code })).status, 403);
    assert.equal((await call('ada', 'POST', url, { code: '0000' })).status, 400);
    assert.equal((await call('ada', 'POST', url, { code: session.code })).status, 200);
    await call('ada', 'POST', url, { code: session.code });
    assert.equal(await m('attendance').countDocuments(), 1, 'marking twice makes one record');
    assert.equal((await call('head', 'GET', `/lms/attendance/sessions/${session._id}`)).students[0].status, 'present');
    await call('head', 'POST', `/lms/attendance/sessions/${session._id}/close`);
    assert.equal((await call('ada', 'POST', url, { code: session.code })).status, 409);
  });

  await t.test('a student cannot read other students\' attendance', async () => {
    assert.equal((await call('bola', 'GET', '/lms/attendance')).attendance.length, 0);
    assert.equal((await call('bola', 'GET', `/lms/attendance?student=${ada}`)).attendance.length, 0);
    assert.equal((await call('ada', 'GET', '/lms/attendance')).attendance.length, 1);
  });
});
