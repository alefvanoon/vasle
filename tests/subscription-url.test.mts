import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);

test('subscription URL helpers are declared before strict Ucode callers use them', () => {
  const positions = [
    'function parseIpv4(',
    'function validDnsHost(',
    'function validSubscriptionHost(',
    'function subscriptionUrlParts(',
    'function validSubscriptionUrl(',
    'function resolveSubscriptionAddress(',
    'function fetchSubscription(',
  ].map((name) => source.indexOf(name));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(
    positions,
    [...positions].sort((a, b) => a - b)
  );
});

test('Ucode subscription URL validation avoids unsupported regex syntax', () => {
  const match = source.match(
    /function validSubscriptionUrl\(value\) \{([\s\S]*?)\n\}/
  );
  assert.ok(match, 'URL validator exists');
  assert.doesNotMatch(match[1], /\(\?:/);
  assert.doesNotMatch(match[1], /\\s/);
});
