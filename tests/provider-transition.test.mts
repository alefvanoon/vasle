import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);

test('Xray activation requires a valid selected server and never falls back to a stale outbound', () => {
  const start = source.indexOf(
    'let data = loadData(), server = null;',
    source.indexOf('function setProvider')
  );
  const end = source.indexOf("setSetting('provider', 'xray')", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const branch = source.slice(start, end);
  assert.match(branch, /if \(!server \|\| !validServer\(server\)\)/);
  assert.match(branch, /let targetOutbound = outboundFor\(server\)/);
  assert.doesNotMatch(branch, /data\.original_outbound/);
});

test('Xray switch stages the selected profile before disabling the Firefox provider', () => {
  const start = source.indexOf(
    'let data = loadData(), server = null;',
    source.indexOf('function setProvider')
  );
  const end = source.indexOf("setSetting('provider', 'xray')", start);
  const branch = source.slice(start, end);
  assert.ok(
    branch.indexOf('applyOutbound(targetOutbound, data)') <
      branch.indexOf('runXrayProxy()')
  );
  assert.ok(
    branch.indexOf('runXrayProxy()') <
      branch.indexOf("armanRequest('POST', '/api/power', { on: false })")
  );
  assert.match(branch, /could not remove its Xray routing/);
});

test('transparent proxy status delegates to the network helper health check', () => {
  const start = source.indexOf('function transparentState()');
  const end = source.indexOf('\n}', start);
  assert.ok(start >= 0 && end > start);
  const fn = source.slice(start, end);
  assert.match(fn, /network status/);
  assert.match(fn, /'active', 'inactive', 'transitioning', 'unhealthy'/);
  assert.match(
    fn,
    /partial: state == 'transitioning' \|\| state == 'unhealthy'/
  );
  assert.doesNotMatch(fn, /nft list table|network\.state/);
});

test('network interception is verified inactive before managed Xray is stopped', () => {
  const start = source.indexOf('function stopTransparentProxy()');
  const end = source.indexOf('\nfunction stopXrayBeforeSelectionLoss()', start);
  const fn = source.slice(start, end);
  assert.ok(
    fn.indexOf('removeNetworkInterception()') <
      fn.indexOf("init_action('vasle-xray', 'stop')")
  );
  assert.match(source, /state\.state != 'inactive'/);
  assert.match(source, /managed Xray remains unchanged/);
});

test('restart refuses unverified routing state and verifies cleanup before restart', () => {
  const start = source.indexOf('function serviceAction(request)');
  const end = source.indexOf('\nfunction setAutostart(request)', start);
  const fn = source.slice(start, end);
  assert.ok(
    fn.indexOf('network.partial') <
      fn.indexOf("init_action('vasle-xray', 'restart')")
  );
  assert.ok(
    fn.indexOf('removeNetworkInterception()') <
      fn.indexOf("init_action('vasle-xray', 'restart')")
  );
  assert.match(fn, /restart was refused to preserve traffic routing/);
});

test('failed transparent activation does not stop Xray when cleanup cannot be verified', () => {
  const start = source.indexOf('function runXrayProxy()');
  const end = source.indexOf('\nfunction syncBootProvider(', start);
  const fn = source.slice(start, end);
  assert.equal(
    (fn.match(/let removed = removeNetworkInterception\(\)/g) || []).length,
    2
  );
  assert.ok(
    fn.indexOf('if (removed.error)') <
      fn.indexOf("init_action('vasle-xray', 'stop')")
  );
  assert.match(fn, /managed Xray was left running for safety/);
});

test('Xray startup failure also verifies inactive routing before stopping the service', () => {
  const start = source.indexOf('function runXrayProxy()');
  const end = source.indexOf('\nfunction syncBootProvider(', start);
  const fn = source.slice(start, end);
  const failure = fn.indexOf("if (init_action('vasle-xray', 'start') != 0");
  const networkStart = fn.indexOf("if (init_action('vasle', 'start')", failure);
  const branch = fn.slice(failure, networkStart);
  assert.ok(
    branch.indexOf('removeNetworkInterception()') <
      branch.indexOf("init_action('vasle-xray', 'stop')")
  );
  assert.match(
    branch,
    /network cleanup could not be verified and Xray was left unchanged/
  );
});

test('restart failure rechecks interception before it can stop Xray', () => {
  const start = source.indexOf('function serviceAction(request)');
  const end = source.indexOf('\nfunction setAutostart(request)', start);
  const fn = source.slice(start, end);
  const failure = fn.indexOf("if (init_action('vasle-xray', 'restart') != 0");
  const branch = fn.slice(failure, fn.indexOf('\n\t\t}', failure));
  assert.ok(
    branch.indexOf('removeNetworkInterception()') <
      branch.indexOf("init_action('vasle-xray', 'stop')")
  );
  assert.match(
    branch,
    /network cleanup could not be verified and Xray was left running/
  );
});

test('server-list changes stop on unknown routing state rather than treating it as inactive', () => {
  const start = source.indexOf('function stopXrayBeforeSelectionLoss()');
  const end = source.indexOf('\nfunction redact(', start);
  const fn = source.slice(start, end);
  assert.match(fn, /let network = transparentState\(\)/);
  assert.match(
    fn,
    /if \(network\.partial\)[\s\S]*selected server was left unchanged/
  );
  assert.match(fn, /network\.state == 'inactive'/);
});
