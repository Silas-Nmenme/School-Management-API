const test = require('node:test');
const assert = require('node:assert/strict');
const { featuresForPlan, limitsForPlan } = require('../src/services/plan-entitlements');

test('each paid tier receives the confirmed distinct privilege set', () => {
  assert.deepEqual(featuresForPlan('basic'), []);
  assert.ok(featuresForPlan('standard').includes('attendance'));
  assert.ok(!featuresForPlan('standard').includes('exams'));
  assert.ok(featuresForPlan('premium').includes('reports'));
  assert.ok(!featuresForPlan('premium').includes('bulk_tools'));
  assert.ok(featuresForPlan('enterprise').includes('bulk_tools'));
});

test('plan limits use saved configuration and sensible tier defaults', () => {
  assert.deepEqual(limitsForPlan({ key: 'standard', studentLimit: 1200, staffLimit: 100, courseLimit: 600 }), {
    students: 1200, staff: 100, courses: 600
  });
  assert.deepEqual(limitsForPlan({ key: 'basic' }), {
    students: 300, staff: 30, courses: 200
  });
});
