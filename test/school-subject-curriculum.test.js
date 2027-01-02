const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSubjectSeeds, subjectLevels } = require('../src/services/school-subject-curriculum');

test('primary starter subjects include UK and Nigerian curriculum subjects', () => {
  const subjects = buildSubjectSeeds('Primary school', 'Primary 1');
  const names = subjects.map(subject => subject.name);
  assert.ok(names.includes('Mathematics'));
  assert.ok(names.includes('Nigerian Language (school-selected)'));
  assert.ok(subjects.every(subject => subject.sourceReference.includes('nerdc.gov.ng')));
  assert.equal(new Set(subjects.map(subject => subject.code)).size, subjects.length);
});

test('secondary subjects seed for individual junior and senior levels', () => {
  for (const level of ['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3']) {
    const subjects = buildSubjectSeeds('Secondary school', level);
    assert.ok(subjects.length > 0, `${level} should have starter subjects`);
    assert.ok(subjects.every(subject => subject.level === level));
  }
  assert.ok(buildSubjectSeeds('Secondary school', 'SS 1').some(subject => subject.name === 'Biology'));
});

test('subject seeding rejects levels that do not fit the selected school type', () => {
  assert.deepEqual(buildSubjectSeeds('Primary school', 'JSS 1'), []);
  assert.deepEqual(buildSubjectSeeds('University', '100L'), []);
  assert.ok(subjectLevels.includes('Primary 6'));
});

test('school-type aliases map only to their permitted subject levels', () => {
  assert.ok(buildSubjectSeeds('Nursery/Primary', 'Primary 2').length > 0);
  assert.deepEqual(buildSubjectSeeds('Secondary', 'Primary 2'), []);
  assert.ok(buildSubjectSeeds('Primary and Secondary', 'JSS 1').length > 0);
  assert.ok(buildSubjectSeeds('Primary and Secondary', 'Primary 1').length > 0);
});
