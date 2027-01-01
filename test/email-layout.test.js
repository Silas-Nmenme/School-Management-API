const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const layoutEmail = require('../src/emails/layout');

const templatesDirectory = path.join(__dirname, '..', 'src', 'emails', 'templates');
const templates = fs.readdirSync(templatesDirectory).filter(name => name.endsWith('.html'));

test('every email template uses the shared responsive email layout without external assets', async (t) => {
  assert.ok(templates.length > 0, 'expected email templates to be present');

  for (const template of templates) {
    await t.test(template, () => {
      const source = fs.readFileSync(path.join(templatesDirectory, template), 'utf8');
      const output = layoutEmail(source);

      assert.match(output, /class="email-card"/);
      assert.match(output, /class="email-content"/);
      assert.match(output, /background: #f1f5f9/);
      assert.equal((output.match(/<html\b/gi) || []).length, 1);
      assert.equal((output.match(/<body\b/gi) || []).length, 1);
      assert.doesNotMatch(output, /<link\b|@keyframes|fonts\.googleapis|cdnjs\.cloudflare|cdn\.jsdelivr/i);
      assert.match(output, /\{\{/);
    });
  }
});

test('email layout wraps plain HTML fragments in a complete branded document', () => {
  const output = layoutEmail('<p>Hello {{firstname}}</p>');

  assert.match(output, /<html lang="en">/);
  assert.match(output, /<body style=/);
  assert.match(output, /Hello \{\{firstname\}\}/);
});
