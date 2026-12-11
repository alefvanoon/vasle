import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);
const declaration = source.match(/^const SENSITIVE_LOG_LINE = (\/.*\/)i;$/m);
assert.ok(declaration, 'backend must declare a single sensitive-field matcher');
const sensitiveField = new RegExp(declaration[1].slice(1, -1), 'i');
const redactor = source.match(/function redact\(text\) \{[\s\S]*?\n}\n/);
assert.ok(redactor, 'backend log redactor must be present');

test('JSON, header, and key-value credential fields match the backend redaction rule', () => {
  const examples = [
    'Xray: {"token":"fixture-token-not-real"}',
    'outbound: {"privateKey":"fixture-private-key-not-real"}',
    'config: {"uuid": "fixture-uuid-not-real"}',
    'Authorization: Bearer fixture-bearer-not-real',
    'X-API-Key: fixture-api-key-not-real',
    '{"clientSecret":"fixture-client-secret-not-real"}',
    'access_token=fixture-access-token-not-real',
    'subscription_url: https://example.invalid/fixture',
  ];

  for (const line of examples) {
    assert.match(line, sensitiveField, line);
  }

  assert.match(redactor[0], /match\(line, SENSITIVE_LOG_LINE\)/);
  assert.match(redactor[0], /\[REDACTED SENSITIVE LOG ENTRY\]/);
});

test('PEM private-key blocks are discarded through their matching end marker', () => {
  assert.match(redactor[0], /-----BEGIN \[\^-\]\*PRIVATE KEY-----/);
  assert.match(redactor[0], /-----END \[\^-\]\*PRIVATE KEY-----/);
  assert.match(redactor[0], /privateKeyBlock/);
  assert.match(redactor[0], /\[REDACTED PRIVATE KEY BLOCK\]/);
});
