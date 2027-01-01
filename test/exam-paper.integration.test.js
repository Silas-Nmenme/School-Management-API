// Lecturer writes questions, student sits the exam, marking and approval.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const base = process.env.TEST_MONGODB_URI;

test('online examination end to end', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 90000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_exams`;
  const mongoose = require('mongoose'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (n) => require(`../src/models/${n}.schema`);
  const port = 3988, secret = 'exam-secret';
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'n@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '' } });
  t.after(async () => { server.kill(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => String(d).includes('running on port') && resolve()); server.stderr.resume(); server.on('exit', () => reject(new Error('server exited'))); });

  const school = await m('tenant').create({ name: 'Bethel College', slug: 'bethel', contactEmail: 'a@test.io', status: 'active' });
  await m('subscription').create({ tenant: school._id, plan: 'basic', status: 'active', currentPeriodEndsAt: new Date(Date.now() + 864e5) });
  const oid = () => new mongoose.Types.ObjectId();
  const [ada, bola, lecturer, examOfficer, stranger, offering] = Array.from({ length: 6 }, oid);
  const course = await m('course').create({ tenant: school._id, courseId: 'CSC101', name: 'Introduction to Computing' });
  const put = (collection, doc) => mongoose.connection.collection(collection).insertOne({ tenant: school._id, ...doc });
  await put('courseofferings', { _id: offering, lecturer, course: course._id });
  for (const [i, s] of [ada, bola].entries()) {
    await put('students', { _id: s, Firstname: `S${i}`, Lastname: 'X', studentId: `S${i}`, phone: `P${i}`, email: `s${i}@test.io` });
    await put('courseregistrations', { student: s, offering, status: 'registered' });
  }
  const admin = await m('admin').create({ tenant: school._id, name: 'School Admin', email: 'admin@test.io', password: 'test-password', role: 'admin' });
  const sign = (id, role) => jwt.sign({ id: String(id), role, tenantId: school.id }, secret);
  const who = {
    lecturer: sign(lecturer, 'lecturer'),
    examOfficer: sign(examOfficer, 'exam_officer'),
    stranger: sign(stranger, 'lecturer'),
    admin: sign(admin._id, 'admin'),
    ada: sign(ada, 'student'),
    bola: sign(bola, 'student')
  };
  const call = async (as, method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Tenant-Slug': 'bethel', Authorization: `Bearer ${who[as]}` } });
    return { status: res.status, ...(await res.json()) };
  };

  const { exam } = await call('lecturer', 'POST', '/exams', { offering: String(offering), title: 'Test', startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600000), durationMinutes: 30, maxScore: 1, status: 'draft' });
  const questions = [{ type: 'choice', prompt: '2 + 2?', options: ['3', '4'], correct: 1, marks: 3 }, { type: 'text', prompt: 'Explain', marks: 5 }];

  await t.test('only the exam officer manages questions, and answers stay secret', async () => {
    assert.equal((await call('lecturer', 'PUT', `/exams/${exam._id}/questions`, { questions })).status, 403);
    assert.equal((await call('admin', 'GET', `/exams/${exam._id}/questions`)).status, 403);
    assert.equal((await call('ada', 'GET', `/exams/${exam._id}/questions`)).status, 403);
    assert.equal((await call('examOfficer', 'PUT', `/exams/${exam._id}/questions`, { questions: [{ ...questions[0], correct: -1 }] })).status, 400);
    assert.equal((await call('examOfficer', 'PUT', `/exams/${exam._id}/questions`, { questions })).maxScore, 8);
    assert.equal((await call('ada', 'POST', `/exams/${exam._id}/attempts`)).status, 404, 'draft exams cannot be started');
    await call('examOfficer', 'PATCH', `/exams/${exam._id}`, { status: 'published' });
    const listed = await call('ada', 'GET', '/exams');
    assert.equal(listed.exams[0].questions, undefined);
    assert.equal(listed.exams[0].offering.course.courseId, 'CSC101');
  });

  let ids;
  await t.test('student sits the exam without seeing answers', async () => {
    const { attempt } = await call('ada', 'POST', `/exams/${exam._id}/attempts`);
    const paper = await call('ada', 'GET', `/exams/attempts/${attempt._id}/paper`);
    assert.ok(!JSON.stringify(paper).includes('correct'));
    ids = paper.questions.map((q) => q.id);
    assert.equal((await call('bola', 'GET', `/exams/attempts/${attempt._id}/paper`)).status, 404);
    await call('ada', 'PATCH', `/exams/attempts/${attempt._id}/answers`, { answers: { [ids[0]]: 1, junk: 'x' } });
    assert.deepEqual(Object.keys((await call('ada', 'GET', `/exams/attempts/${attempt._id}/paper`)).answers), [ids[0]]);
    assert.equal((await call('ada', 'POST', `/exams/attempts/${attempt._id}/submit`, { answers: { [ids[0]]: 1, [ids[1]]: 'Because' } })).status, 200);
    assert.equal((await call('ada', 'POST', `/exams/attempts/${attempt._id}/submit`, { answers: {} })).status, 409);
    assert.equal((await call('ada', 'POST', `/exams/${exam._id}/attempts`)).status, 409);
    assert.equal((await call('examOfficer', 'PUT', `/exams/${exam._id}/questions`, { questions })).status, 409, 'locked once sat');
  });

  await t.test('written answers are marked, then the score waits for approval', async () => {
    assert.equal((await call('lecturer', 'GET', `/exams/${exam._id}/marking`)).status, 403);
    assert.equal((await call('admin', 'GET', `/exams/${exam._id}/marking`)).status, 403);
    assert.equal((await call('lecturer', 'GET', '/exams/attempts')).status, 403);
    assert.equal((await call('admin', 'GET', '/exams/attempts')).status, 403);
    const [row] = (await call('examOfficer', 'GET', `/exams/${exam._id}/marking`)).attempts;
    assert.equal(row.score, null);
    assert.equal(row.questions[0].correct, true);
    assert.equal(row.questions[0].earned, 3);
    assert.equal((await call('admin', 'POST', `/exams/attempts/${row._id}/mark`, { marks: { [ids[1]]: 4 } })).status, 403);
    assert.equal((await call('examOfficer', 'POST', `/exams/attempts/${row._id}/mark`, { marks: { [ids[1]]: 9 } })).status, 400);
    assert.equal((await call('examOfficer', 'POST', `/exams/attempts/${row._id}/mark`, { marks: { [ids[1]]: 4 } })).score, 7);
    const result = await m('exam-result').findOne({ student: ada });
    assert.deepEqual([result.score, result.published, result.approvalStatus], [7, false, 'draft']);
    assert.equal((await call('admin', 'POST', '/exams/results', { exam: exam.id, attempt: result.attempt, student: ada, score: 7 })).status, 403);
    assert.deepEqual((await call('ada', 'GET', '/exams/results/published')).results, []);
    assert.equal((await call('examOfficer', 'POST', '/desk/results/approve', { results: [{ id: result.id, score: 7 }] })).status, 403);
    assert.equal((await call('examOfficer', 'POST', '/exams/results/submit-for-approval', { exam: exam.id })).submitted, 1);
    assert.equal((await call('examOfficer', 'GET', '/desk/results/pending')).status, 403);
    const pending = await call('admin', 'GET', '/desk/results/pending');
    assert.equal(pending.results.length, 1);
    const approved = await call('admin', 'POST', '/desk/results/approve', { results: [{ id: result.id, score: 7 }] });
    assert.equal(approved.approved, 1);
    const published = await call('ada', 'GET', '/exams/results/published');
    assert.deepEqual(published.results.map(item => item.score), [7]);
    assert.equal(published.results[0].exam.offering.course.courseId, 'CSC101');
  });

  await t.test('time running out submits what was saved', async () => {
    const { attempt } = await call('bola', 'POST', `/exams/${exam._id}/attempts`);
    await call('bola', 'PATCH', `/exams/attempts/${attempt._id}/answers`, { answers: { [ids[0]]: 1 } });
    await mongoose.connection.collection('examattempts').updateOne({ student: bola }, { $set: { startedAt: new Date(Date.now() - 3600000) } });
    assert.equal((await call('bola', 'POST', `/exams/attempts/${attempt._id}/submit`, { answers: { [ids[0]]: 1 } })).status, 410);
    assert.equal((await m('exam-result').findOne({ student: bola })).score, 3);
  });
});
