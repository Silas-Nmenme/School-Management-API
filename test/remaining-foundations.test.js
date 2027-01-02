const test = require('node:test');
const assert = require('node:assert/strict');

const FileAsset = require('../src/models/file-asset.schema');
const Invoice = require('../src/models/invoice.schema');
const Payment = require('../src/models/payment.schema');
const { PlanTransfer } = require('../src/models/platform.schema');
const DeletionRequest = require('../src/models/deletion-request.schema');
const Exam = require('../src/models/exam.schema');
const ExamAttempt = require('../src/models/exam-attempt.schema');
const ExamResult = require('../src/models/exam-result.schema');

test('payment transfer indexes retain invoice lookups without duplicate key patterns', () => {
  const indexes = Payment.schema.indexes();
  const keyPatterns = indexes.map(([fields]) => JSON.stringify(fields));
  assert.equal(new Set(keyPatterns).size, keyPatterns.length);

  const transferIndex = indexes.find(([fields]) =>
    fields.invoice === 1 &&
    fields.provider === 1 &&
    fields.status === 1
  );
  assert.ok(transferIndex);
  assert.equal(transferIndex[1].unique, true);
  assert.deepEqual(transferIndex[1].partialFilterExpression, {
    provider: 'bank_transfer',
    status: 'pending'
  });
});

test('plan transfer indexes retain tenant lookups without duplicate key patterns', () => {
  const indexes = PlanTransfer.schema.indexes();
  const keyPatterns = indexes.map(([fields]) => JSON.stringify(fields));
  assert.equal(new Set(keyPatterns).size, keyPatterns.length);

  const pendingIndex = indexes.find(([fields]) =>
    fields.tenant === 1 &&
    fields.status === 1
  );
  assert.ok(pendingIndex);
  assert.equal(pendingIndex[1].unique, true);
  assert.deepEqual(pendingIndex[1].partialFilterExpression, { status: 'pending' });
});

test('only one active deletion request can exist per tenant', () => {
  const index = DeletionRequest.schema.indexes()
    .find(([fields]) => fields.tenant === 1 && Object.keys(fields).length === 1);
  assert.ok(index);
  assert.equal(index[1].unique, true);
  assert.deepEqual(index[1].partialFilterExpression, {
    status: { $in: ['pending', 'purging', 'purge_failed'] }
  });
});

test('file assets are unique per tenant and storage key', () => {
  const index = FileAsset.schema.indexes()
    .find(([fields]) => fields.tenant === 1 && fields.key === 1);
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('invoice numbers are unique per tenant', () => {
  const index = Invoice.schema.indexes()
    .find(([fields]) => fields.tenant === 1 && fields.invoiceNumber === 1);
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('payment references are unique per tenant and provider', () => {
  const index = Payment.schema.indexes()
    .find(([fields]) =>
      fields.tenant === 1 &&
      fields.provider === 1 &&
      fields.providerReference === 1
    );
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('exam attempts prevent duplicate tenant exam student attempts', () => {
  const index = ExamAttempt.schema.indexes()
    .find(([fields]) =>
      fields.tenant === 1 &&
      fields.exam === 1 &&
      fields.student === 1
    );
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('exam results prevent duplicate tenant exam student results', () => {
  const index = ExamResult.schema.indexes()
    .find(([fields]) =>
      fields.tenant === 1 &&
      fields.exam === 1 &&
      fields.student === 1
    );
  assert.ok(index);
  assert.equal(index[1].unique, true);
  assert.equal(new ExamResult().approvalStatus, 'pending');
});

test('exam title is unique per tenant and offering', () => {
  const index = Exam.schema.indexes()
    .find(([fields]) =>
      fields.tenant === 1 &&
      fields.offering === 1 &&
      fields.title === 1
    );
  assert.ok(index);
  assert.equal(index[1].unique, true);
});
