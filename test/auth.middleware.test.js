const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { isAuthenticated, requireRole } = require('../src/middlewares/isAuth');
const { tenantFilter } = require('../src/middlewares/tenant');
const { requireFeature } = require('../src/middlewares/subscription');
const TenantMembership = require('../src/models/tenant-membership.schema');

test('isAuthenticated rejects missing authorization header', () => {
  const req = { headers: {} };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    }
  };

  isAuthenticated(req, res, () => assert.fail('next should not be called'));
  assert.equal(res.statusCode, 401);
});

test('isAuthenticated accepts a valid bearer token', () => {
  process.env.JWT_SECRET = 'test-secret';
  const token = jwt.sign({ id: '1', role: 'student' }, process.env.JWT_SECRET);
  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    }
  };

  let called = false;
  isAuthenticated(req, res, () => {
    called = true;
  });

  assert.equal(called, true);
  assert.equal(req.auth.role, 'student');
});

test('isAuthenticated rejects a token from another tenant', () => {
  process.env.JWT_SECRET = 'test-secret';
  const token = jwt.sign({ id: '1', role: 'student', tenantId: 'tenant-a' }, process.env.JWT_SECRET);
  const req = {
    tenantId: 'tenant-b',
    headers: { authorization: `Bearer ${token}` }
  };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    }
  };

  isAuthenticated(req, res, () => assert.fail('next should not be called'));
  assert.equal(res.statusCode, 403);
});

test('isAuthenticated blocks first-login student tokens from all routes except password change', () => {
  process.env.JWT_SECRET = 'test-secret';
  const token = jwt.sign({
    id: 'student-1',
    role: 'student',
    mustChangePassword: true
  }, process.env.JWT_SECRET);
  const makeResponse = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; }
  });

  const blockedResponse = makeResponse();
  isAuthenticated({
    baseUrl: '/api/students',
    path: '/profile',
    headers: { authorization: `Bearer ${token}` }
  }, blockedResponse, () => assert.fail('dashboard request should be blocked'));
  assert.equal(blockedResponse.statusCode, 403);
  assert.equal(blockedResponse.payload.code, 'PASSWORD_CHANGE_REQUIRED');

  const allowedResponse = makeResponse();
  let called = false;
  isAuthenticated({
    baseUrl: '/api/students',
    path: '/change-password',
    headers: { authorization: `Bearer ${token}` }
  }, allowedResponse, () => { called = true; });
  assert.equal(called, true);
});

test('tenantFilter adds the resolved tenant to query filters', () => {
  const req = { tenantId: 'tenant-123' };
  assert.deepEqual(
    tenantFilter(req, { status: 'active' }),
    { status: 'active', tenant: 'tenant-123' }
  );
});

test('tenantFilter preserves filters when no tenant is resolved', () => {
  assert.deepEqual(tenantFilter({}, { status: 'active' }), { status: 'active' });
});

test('requireFeature allows a subscribed feature', () => {
  const req = { subscription: { features: ['exams', 'attendance'] } };
  const res = {};
  let called = false;
  requireFeature('exams')(req, res, () => { called = true; });
  assert.equal(called, true);
});

test('requireFeature rejects an unavailable feature', () => {
  const req = { subscription: { features: ['attendance'] } };
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; }
  };
  requireFeature('exams')(req, res, () => assert.fail('next should not be called'));
  assert.equal(res.statusCode, 403);
});

test('requireFeature treats an empty entitlement list as no optional features', () => {
  const req = { subscription: { features: [] } };
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; }
  };
  requireFeature('lms')(req, res, () => assert.fail('next should not be called'));
  assert.equal(res.statusCode, 403);
});

test('tenant membership enforces unique tenant and user identity', () => {
  const indexes = TenantMembership.schema.indexes();
  assert.ok(indexes.some(([fields, options]) =>
    fields.tenant === 1 &&
    fields.userModel === 1 &&
    fields.user === 1 &&
    options.unique === true
  ));
});

test('requireRole accepts an allowed role', () => {
  const req = { auth: { role: 'admin' } };
  const res = {};
  let called = false;

  requireRole('admin', 'superadmin')(req, res, () => {
    called = true;
  });

  assert.equal(called, true);
});

test('requireRole rejects an unallowed role', () => {
  const req = { auth: { role: 'student' } };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    }
  };

  requireRole('admin')(req, res, () => assert.fail('next should not be called'));
  assert.equal(res.statusCode, 403);
});
