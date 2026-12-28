const test = require('node:test');
const assert = require('node:assert/strict');
const staffRouter = require('../src/routes/staff.routes');
const paymentsRouter = require('../src/routes/payments.routes');

const routeRoleGate = (router, path, method, middlewareIndex) => {
  const route = router.stack.find(layer =>
    layer.route?.path === path && layer.route.methods[method]
  ).route;
  return route.stack[middlewareIndex].handle;
};
const changePasswordRoleGate = routeRoleGate(staffRouter, '/change-password', 'post', 1);
const staffDashboardRoleGate = routeRoleGate(staffRouter, '/dashboard', 'get', 1);
const invoiceStudentsRoleGate = routeRoleGate(paymentsRouter, '/students', 'get', 2);

const runRoleGate = (middleware, role) => {
  const req = { auth: { role } };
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

  middleware(req, res, () => {
    called = true;
  });

  return { called, res };
};

test('all supported staff roles can access the self-service password-change endpoint', () => {
  for (const role of ['staff', 'teacher', 'administrator', 'lecturer', 'finance', 'librarian']) {
    assert.equal(runRoleGate(changePasswordRoleGate, role).called, true, role);
  }
});

test('finance can use the invoice student picker but not staff operations', () => {
  assert.equal(runRoleGate(invoiceStudentsRoleGate, 'finance').called, true);
  const staffDashboard = runRoleGate(staffDashboardRoleGate, 'finance');
  assert.equal(staffDashboard.called, false);
  assert.equal(staffDashboard.res.statusCode, 403);
});

test('non-finance staff cannot use the finance invoice student picker', () => {
  const denied = runRoleGate(invoiceStudentsRoleGate, 'librarian');
  assert.equal(denied.called, false);
  assert.equal(denied.res.statusCode, 403);
});
