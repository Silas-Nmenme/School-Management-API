const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { isAuthenticated, requireRole } = require('../src/middlewares/isAuth');
const { tenantFilter } = require('../src/middlewares/tenant');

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
