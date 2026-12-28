const test = require('node:test');
const assert = require('node:assert/strict');
const staffRouter = require('../src/routes/staff.routes');

const changePasswordRoute = staffRouter.stack.find(layer =>
  layer.route?.path === '/change-password' && layer.route.methods.post
).route;
const requireStaffRole = changePasswordRoute.stack[1].handle;

test('finance staff can access the self-service password-change endpoint', () => {
  const req = { auth: { role: 'finance' } };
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
  let called = false;

  requireStaffRole(req, res, () => {
    called = true;
  });

  assert.equal(called, true);
});

test('non-staff roles cannot access the self-service password-change endpoint', () => {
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

  requireStaffRole(req, res, () => assert.fail('next should not be called'));

  assert.equal(res.statusCode, 403);
  assert.equal(res.payload.message, 'Insufficient permissions');
});
