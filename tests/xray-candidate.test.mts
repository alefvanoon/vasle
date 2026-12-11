import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);

test('Xray candidate config filename keeps the JSON extension', () => {
  const match = source.match(/let candidatePath = '([^']+)'/);
  assert.ok(match, 'candidate config path exists');
  assert.match(match[1], /\.json$/);
});

test('clean Xray config generation includes a protected TCP/UDP transparent inbound', () => {
  const generator = source.match(
    /function defaultXrayConfig\(proxy, data\) \{[\s\S]*?\n\}/
  )?.[0];
  assert.ok(generator, 'default Vasle Xray config generator exists');
  assert.match(generator, /tag: 'vasle-transparent'/);
  assert.match(generator, /protocol: 'dokodemo-door'/);
  assert.match(generator, /network: 'tcp,udp'/);
  assert.match(generator, /tproxy: 'tproxy'/);
  assert.match(generator, /tag: 'direct', protocol: 'freedom'/);
  assert.match(generator, /tag: 'block', protocol: 'blackhole'/);
});

test('candidate configs are validated before install and the previous config is retained for recovery', () => {
  const apply = source.match(
    /function applyCandidate\(candidate, forceRestart\) \{[\s\S]*?\n\}/
  )?.[0];
  assert.ok(apply, 'candidate application method exists');
  assert.ok(apply.indexOf('run -test -c') < apply.indexOf('/bin/mv -f'));
  assert.match(apply, /xray-last-good\.json/);
  assert.match(apply, /previous config was restored/);
});

test('Xray binary discovery uses Ucode access() boolean semantics', () => {
  const apply = source.match(
    /function applyCandidate\(candidate, forceRestart\) \{[\s\S]*?\n\}/
  )?.[0];
  assert.ok(apply, 'candidate application method exists');
  assert.match(apply, /access\('\/usr\/bin\/xray', 'x'\) \?/);
  assert.doesNotMatch(apply, /access\([^\n]+\)\s*==\s*0/);
});
