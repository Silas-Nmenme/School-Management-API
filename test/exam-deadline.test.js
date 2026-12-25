const test = require('node:test');
const assert = require('node:assert/strict');

const { getAttemptDeadline } = require('../src/controller/exams.controller');

test('exam attempt deadline is capped by both duration and scheduled end', () => {
  const attempt = { startedAt: new Date('2026-01-01T10:00:00.000Z') };
  const durationBound = getAttemptDeadline(attempt, {
    endsAt: new Date('2026-01-01T12:00:00.000Z'),
    durationMinutes: 60
  });
  const scheduleBound = getAttemptDeadline(attempt, {
    endsAt: new Date('2026-01-01T10:30:00.000Z'),
    durationMinutes: 60
  });

  assert.equal(durationBound.toISOString(), '2026-01-01T11:00:00.000Z');
  assert.equal(scheduleBound.toISOString(), '2026-01-01T10:30:00.000Z');
});
