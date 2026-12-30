// Class scores, course slip, unpaid fees and reminders.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const base = process.env.TEST_MONGODB_URI;

test('scores, slip and unpaid fees end to end', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 90000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_assess`;
  const mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (n) => require(`../src/models/${n}.schema`);
  const port = 3991, secret = 'assess-secret';
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'n@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '' } });
  t.after(async () => { server.kill(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => String(d).includes('running on port') && resolve()); server.stderr.resume(); server.on('exit', () => reject(new Error('server exited'))); });

  const school = await m('tenant').create({ name: 'Bethel College', slug: 'bethel', contactEmail: 'a@test.io', status: 'active' });
  await m('subscription').create({ tenant: school._id, plan: 'basic', status: 'active', currentPeriodEndsAt: new Date(Date.now() + 864e5) });
  const head = await m('admin').create({ tenant: school._id, name: 'Head', email: 'h@test.io', password: await bcrypt.hash('Password123', 4), role: 'admin' });
  const oid = () => new mongoose.Types.ObjectId();
  const put = (collection, doc) => mongoose.connection.collection(collection).insertOne({ tenant: school._id, ...doc });
  const [ada, bola, course, offering, session, semester, exam, lecturer] = Array.from({ length: 8 }, oid);
  await put('students', { _id: ada, Firstname: 'Ada', Lastname: 'Obi', studentId: 'BET000001', email: 'ada@test.io', currentLevel: '100L' });
  await put('students', { _id: bola, Firstname: '=Bola', Lastname: 'Ade', studentId: 'BET000002', email: 'bola@test.io', currentLevel: '100L' });
  await put('courses', { _id: course, courseId: 'CS101', name: 'Intro' });
  await put('academicsessions', { _id: session, name: '2026/2027' });
  await put('semesters', { _id: semester, name: 'First Semester' });
  await put('courseofferings', { _id: offering, course, academicSession: session, semester, lecturer });
  for (const student of [ada, bola]) await put('courseregistrations', { student, offering, academicSession: session, semester, status: 'registered', units: 3 });
  await put('exams', { _id: exam, offering, title: 'Final', maxScore: 70, status: 'published', startsAt: new Date(), endsAt: new Date(), durationMinutes: 60 });
  const sign = (c) => jwt.sign(c, secret, { expiresIn: '1h' });
  const who = {
    head: sign({ id: head.id, email: head.email, role: 'admin', tenantId: school.id }),
    lecturer: sign({ id: String(lecturer), role: 'lecturer', tenantId: school.id }),
    stranger: sign({ id: String(oid()), role: 'lecturer', tenantId: school.id }),
    ada: sign({ id: String(ada), role: 'student', tenantId: school.id })
  };
  const call = async (as, method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Tenant-Slug': 'bethel', Authorization: `Bearer ${who[as]}` } });
    return { status: res.status, ...(await res.json()) };
  };
  const save = (as, ...scores) => call(as, 'POST', `/tools/scores/${exam}`, { scores: scores.map(([studentId, score]) => ({ studentId, score })) });

  await t.test('class scores: all or nothing, lecturer marks wait for approval', async () => {
    assert.equal((await save('ada', ['BET000001', 70])).status, 403);
    assert.equal((await save('stranger', ['BET000001', 10])).status, 403);
    assert.equal((await save('lecturer', ['BET000001', 50], ['BET000002', 99])).status, 400);
    assert.equal(await m('exam-result').countDocuments(), 0);
    const saved = await save('lecturer', ['bet000001', 50], ['BET000002', 40]);
    assert.deepEqual([saved.saved, saved.released], [2, false]);
    assert.equal((await call('ada', 'GET', '/desk/transcript')).semesters.length, 0, 'unapproved marks are hidden');
    assert.equal((await save('head', ['BET000001', 55])).released, true);
    assert.equal((await save('lecturer', ['BET000001', 60])).status, 400, 'released marks are locked to lecturers');
    assert.equal((await call('lecturer', 'GET', `/tools/scores/${exam}`)).students[0].score, 55);
  });

  await t.test('course slip shows only the student\'s own courses and exams', async () => {
    const slip = await call('ada', 'GET', '/tools/course-slip?studentId=BET000002');
    assert.equal(slip.student.studentId, 'BET000001');
    assert.equal(slip.courses[0].exams[0].title, 'Final');
    assert.equal((await call('head', 'GET', '/tools/course-slip?studentId=BET000002')).student.studentId, 'BET000002');
  });

  await t.test('unpaid fees and one reminder a day', async () => {
    const invoice = await m('invoice').create({ tenant: school._id, student: ada, invoiceNumber: 'I1', description: 'Fees', amountMinor: 100000, status: 'partially_paid', dueAt: new Date(Date.now() - 864e5) });
    await put('payments', { invoice: invoice._id, amountMinor: 40000, status: 'successful' });
    const list = await call('head', 'GET', '/tools/debtors');
    assert.deepEqual([list.items.length, list.items[0].balanceMinor, list.items[0].overdue], [1, 60000, 1]);
    assert.equal((await call('ada', 'GET', '/tools/debtors')).status, 403);
    assert.equal((await call('head', 'POST', '/tools/debtors/remind', { students: [String(ada)] })).sent, 1);
    assert.equal((await call('head', 'POST', '/tools/debtors/remind', { students: [String(ada)] })).skipped, 1);
  });
});
