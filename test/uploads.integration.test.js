// Every upload in the app, by every role, against a throwaway database and a stand-in Cloudinary.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const base = process.env.TEST_MONGODB_URI;

test('uploads end to end', { skip: !base && 'TEST_MONGODB_URI not set', timeout: 90000 }, async (t) => {
  assert.match(base, /test/);
  const uri = `${base}_uploads`;
  const mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const m = (n) => require(`../src/models/${n}.schema`);
  const cloud = await require('../scripts/test-fake-cloudinary')();
  const port = 3993, secret = 'upload-secret';
  // This process also checks documents, so point its SDK at the stand-in before anything loads it
  Object.assign(process.env, { JWT_SECRET: secret, STORAGE_PROVIDER: 'cloudinary', CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret', CLOUDINARY_URL: `cloudinary://key:secret@demo?upload_prefix=${encodeURIComponent(cloud.url)}` });
  const server = spawn(process.execPath, ['-r', './scripts/test-fake-mail.js', 'index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: secret, PORT: String(port), EMAIL_USER: 'n@test.io', EMAIL_PASS: 'x', DEFAULT_TENANT_SLUG: '', BASE_DOMAIN: '', STORAGE_PROVIDER: 'cloudinary', CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret', CLOUDINARY_URL: `cloudinary://key:secret@demo?upload_prefix=${encodeURIComponent(cloud.url)}` } });
  t.after(async () => { server.kill(); cloud.server.close(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => String(d).includes('running on port') && resolve()); server.stderr.resume(); server.on('exit', () => reject(new Error('server exited'))); });

  const school = await m('tenant').create({ name: 'Bethel College', slug: 'bethel', contactEmail: 'a@test.io', status: 'active' });
  await m('subscription').create({ tenant: school._id, plan: 'basic', status: 'active', currentPeriodEndsAt: new Date(Date.now() + 864e5) });
  const admin = await m('admin').create({ tenant: school._id, name: 'Head', email: 'h@test.io', password: await bcrypt.hash('Password123', 4), role: 'admin' });
  const student = (await m('student').collection.insertOne({ tenant: school._id, Firstname: 'Ada', Lastname: 'Obi', email: 'ada@test.io', studentId: 'S1' })).insertedId;
  const id = () => new mongoose.Types.ObjectId();
  const lecturer = id();
  const sign = (c) => jwt.sign(c, secret, { expiresIn: '1h' });
  const who = {
    admin: sign({ id: admin.id, role: 'admin', tenantId: school.id }),
    lecturer: sign({ id: String(lecturer), role: 'lecturer', tenantId: school.id }),
    student: sign({ id: String(student), role: 'student', tenantId: school.id })
  };
  const call = async (as, method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Tenant-Slug': 'bethel', ...(as && { Authorization: `Bearer ${who[as]}` }) } });
    return { status: res.status, ...(await res.json()) };
  };
  const send = async (prepared, name) => {
    const form = new FormData();
    Object.entries(prepared.uploadFields).forEach(([k, v]) => form.append(k, String(v)));
    form.append('file', new Blob(['content']), name);
    const res = await fetch(prepared.uploadUrl.replace('https://api.cloudinary.com', cloud.url), { method: 'POST', body: form });
    return res.json();
  };
  const upload = async (as, purpose, name, mimeType) => {
    const prepared = await call(as, 'POST', '/files/presign', { purpose, originalName: name, mimeType, sizeBytes: 7 });
    assert.equal(prepared.status, 201, prepared.message);
    const stored = await send(prepared, name);
    const confirmed = await call(as, 'PATCH', `/files/${prepared.assetId}/confirm`, { resourceType: stored.resource_type });
    assert.equal(confirmed.status, 200, confirmed.message);
    return { ...prepared, asset: confirmed.asset };
  };
  const opens = async (result) => {
    assert.ok(result.downloadUrl, result.message);
    const res = await fetch(result.downloadUrl);
    assert.equal(res.status, 200, `download failed: ${await res.text()}`);
  };
  const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const files = [['Silas-Onyekachi-Resume..docx', docx], ['notes (final).pdf', 'application/pdf'], ['photo.png', 'image/png'], ['old.doc', 'application/msword'], ['list.txt', 'text/plain']];

  await t.test('Files page: every role and file type uploads, downloads and deletes', async () => {
    for (const as of ['admin', 'lecturer', 'student']) {
      for (const [name, mime] of files) {
        const { assetId } = await upload(as, 'other', name, mime);
        await opens(await call(as, 'GET', `/files/${assetId}/download`));
        assert.equal((await call(as, 'DELETE', `/files/${assetId}`)).status, 200);
      }
    }
  });

  const offering = id(), course = id(), programme = id(), session = id(), semester = id(), department = id(), faculty = id();
  await m('course').collection.insertOne({ _id: course, tenant: school._id, courseId: 'CS101', name: 'Intro', department, programme, level: '100L' });
  await m('course-offering').collection.insertOne({ _id: offering, tenant: school._id, course, programme, academicSession: session, semester, status: 'open', capacity: 50 });
  await m('course-registration').collection.insertOne({ tenant: school._id, offering, student, status: 'registered' });

  await t.test('course material: lecturer uploads, student downloads', async () => {
    const { key } = await upload('lecturer', 'course-material', 'week1.pdf', 'application/pdf');
    const made = await call('lecturer', 'POST', '/lms/materials', { offering: String(offering), title: 'Week 1', fileKey: key, mimeType: 'application/pdf', sizeBytes: 7, visibility: 'enrolled' });
    assert.equal(made.status, 201, made.message);
    await opens(await call('student', 'GET', `/lms/materials/${made.material._id}/download`));
  });

  await t.test('assignment: student attaches a file, lecturer downloads it', async () => {
    const assignment = id();
    await m('assignment').collection.insertOne({ _id: assignment, tenant: school._id, offering, title: 'Essay', status: 'published', dueAt: new Date(Date.now() + 864e5) });
    const { key } = await upload('student', 'assignment-submission', 'essay.docx', docx);
    const made = await call('student', 'POST', '/lms/submissions', { assignment: String(assignment), fileKey: key });
    assert.ok(made.submission, made.message);
    await opens(await call('lecturer', 'GET', `/lms/submissions/${made.submission._id}/download`));
  });

  await t.test('admission documents: applicant uploads, admin downloads', async () => {
    const tokens = [];
    for (const [type, name, mimeType] of [['waecResult', 'waec.pdf', 'application/pdf'], ['jambResult', 'jamb.jpg', 'image/jpeg'], ['passportPhoto', 'me.png', 'image/png']]) {
      const prepared = await call(null, 'POST', '/applications/documents/presign', { type, originalName: name, mimeType, sizeBytes: 7 });
      assert.equal(prepared.status, 201, prepared.message);
      await send(prepared, name);
      tokens.push(prepared.uploadToken);
    }
    const { verifyDocuments } = require('../src/services/admission-details');
    const documents = await verifyDocuments(school.id, tokens);
    const application = id();
    await mongoose.connection.collection('applications').insertOne({ _id: application, tenant: school._id, email: 'new@test.io', status: 'Pending', documents });
    for (const doc of documents) await opens(await call('admin', 'GET', `/admin/applications/${application}/documents/${doc.type}`));
  });
});
