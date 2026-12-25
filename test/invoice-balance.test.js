const test = require('node:test');
const assert = require('node:assert/strict');

const { getInvoiceBalance } = require('../src/services/invoice-balance');

test('invoice balances aggregate successful payments and never go below zero', () => {
  assert.deepEqual(getInvoiceBalance(10000, [2500, 1500]), {
    paidMinor: 4000,
    balanceMinor: 6000
  });
  assert.deepEqual(getInvoiceBalance(10000, [7000, 5000]), {
    paidMinor: 12000,
    balanceMinor: 0
  });
});
