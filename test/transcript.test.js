const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTranscript } = require('../src/services/transcript');

const result = (id, units, score, published = true) => ({
  score, published,
  exam: { maxScore: 100, offering: { _id: id, course: { courseId: id, name: id, creditUnits: units }, academicSession: { _id: 's' }, semester: { _id: '1' } } }
});

test('GPA is weighted by credit units and skips courses awaiting approval', () => {
  const transcript = buildTranscript([result('a', 3, 70), result('b', 2, 45), result('c', 3, 90, false)]);
  assert.equal(transcript.units, 5);
  assert.equal(transcript.cgpa, '3.80');
});
