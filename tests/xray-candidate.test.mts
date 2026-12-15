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
    /function applyCandidate\(candidate, forceRestart, selection\) \{[\s\S]*?\n\}/
  )?.[0];
  assert.ok(apply, 'candidate application method exists');
  assert.ok(apply.indexOf('run -test -c') < apply.indexOf('/bin/mv -f'));
  assert.match(apply, /xray-last-good\.json/);
  assert.match(apply, /previous config was restored/);
});

test('Xray binary discovery uses Ucode access() boolean semantics', () => {
  const apply = source.match(
    /function applyCandidate\(candidate, forceRestart, selection\) \{[\s\S]*?\n\}/
  )?.[0];
  assert.ok(apply, 'candidate application method exists');
  assert.match(apply, /access\('\/usr\/bin\/xray', 'x'\) \?/);
  assert.doesNotMatch(apply, /access\([^\n]+\)\s*==\s*0/);
});

test('rollback verifies file, readiness and routing before claiming success', () => {
  const restore = source.slice(
    source.indexOf('function restoreCandidate('),
    source.indexOf('function applyCandidate(')
  );
  assert.ok(
    restore.includes(
      '!atomicWrite(X_CONFIG, saved) || readfile(X_CONFIG) != saved'
    )
  );
  assert.ok(
    restore.includes(
      "init_action('vasle-xray', 'restart') != 0 || !waitManagedXray()"
    )
  );
  assert.ok(restore.includes('routing && !waitForRouting()'));
  assert.ok(source.includes('if (recovery.error)'));
});

test('selection changes only after validating the old readiness and new candidate', () => {
  const stage = source.slice(
    source.indexOf('function applyCandidate('),
    source.indexOf('function applyOutbound(')
  );
  const change = stage.indexOf('selection.data.selected_server = selection.id');
  assert.ok(change > stage.indexOf('transparentState()'));
  assert.ok(change > stage.indexOf('run -test'));
  assert.ok(change > stage.indexOf('/bin/mv -f'));
  assert.ok(change < stage.indexOf("init_action('vasle-xray', 'restart')"));
  assert.ok(
    stage.indexOf('selection.data.selected_server = previousId') <
      stage.indexOf('restoreCandidate(current')
  );
  const select = source.slice(
    source.indexOf('function selectServer('),
    source.indexOf('function addManualServer(')
  );
  assert.ok(!select.includes('saveJson'));
});

test('strict Ucode resolves service helpers before candidate activation and recovery', () => {
  for (const helper of [
    'waitManagedXray',
    'waitForRouting',
    'removeNetworkInterception',
    'stopTransparentProxy',
  ]) {
    assert.equal(
      source.indexOf(helper + '('),
      source.indexOf('function ' + helper + '(') + 'function '.length,
      helper
    );
  }
});
