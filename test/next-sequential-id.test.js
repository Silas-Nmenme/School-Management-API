const test = require('node:test');
const assert = require('node:assert/strict');
const nextSequentialId = require('../src/utils/next-sequential-id');

test('nextSequentialId uses the highest existing numeric suffix, not document count', () => {
  assert.equal(nextSequentialId(['FAC001', 'FAC003'], 'FAC', 3), 'FAC004');
});

test('nextSequentialId starts at one and ignores IDs outside its format', () => {
  assert.equal(nextSequentialId(['custom', 'FAC-X'], 'FAC', 3), 'FAC001');
});
