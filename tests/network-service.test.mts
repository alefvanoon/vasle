import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import type {TestContext} from 'node:test';

const sourcePath = path.resolve('root/usr/libexec/vasle/network');
const source = fs.readFileSync(sourcePath, 'utf8');

function executable(file: string, contents: string) {
  fs.writeFileSync(file, contents, {mode: 0o755});
}

interface HarnessOptions {
  missingNft?: boolean;
  primaryXray?: boolean;
  enabled?: string;
  proxyRouter?: string;
  strictDns?: string;
  killSwitch?: string;
  selectedServer?: string;
  conflict?: string;
  lanInterface?: string;
  fwmark?: string;
  routeTable?: string;
  tproxyPort?: string;
  lanIfname?: string;
  rejectNft?: string;
  failAfterRoute4Add?: string;
  failAfterRule6Add?: string;
  emptyRouteTable?: string;
  lanDevice?: string;
  xrayGid?: string;
}

function harness(t: TestContext, options: HarnessOptions = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vasle-network-test-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));

  const etc = path.join(root, 'etc', 'vasle');
  const run = path.join(root, 'run', 'vasle');
  const proc = path.join(root, 'proc');
  const bin = path.join(root, 'bin');
  fs.mkdirSync(etc, {recursive: true});
  fs.mkdirSync(path.dirname(run), {recursive: true});
  fs.mkdirSync(proc, {recursive: true});
  fs.mkdirSync(bin, {recursive: true});

  const paths = {
    DATA_FILE: path.join(etc, 'data.json'),
    XRAY_CONFIG: path.join(etc, 'xray.json'),
    XRAY_READY: path.join(run, 'xray.ready'),
    PROC_DIR: proc,
    XRAY_BIN: path.join(bin, 'xray'),
    XRAY_BIN_ALT: path.join(bin, 'xray-alt'),
    RUN_DIR: run,
    STATE_FILE: path.join(run, 'network.state'),
    LOCK_DIR: path.join(run, 'network.lock'),
  };
  let helper = source.replace(
    'GROUP_FILE=/etc/group',
    `GROUP_FILE=${path.join(root, 'group')}`
  );
  fs.writeFileSync(path.join(root, 'group'), 'vasle-xray:x:1234:\n');
  const originals = {
    DATA_FILE: '/etc/vasle/data.json',
    XRAY_CONFIG: '/etc/vasle/xray.json',
    XRAY_READY: '/var/run/vasle/xray.ready',
    PROC_DIR: '/proc',
    RUN_DIR: '/var/run/vasle',
    STATE_FILE: '/var/run/vasle/network.state',
    LOCK_DIR: '/var/run/vasle/network.lock',
  };
  for (const [name, original] of Object.entries(originals)) {
    helper = helper.replace(
      `${name}=${original}`,
      `${name}=${paths[name as keyof typeof paths]}`
    );
  }
  helper = helper
    .replaceAll('/usr/bin/xray', paths.XRAY_BIN)
    .replaceAll('/usr/libexec/vasle/xray', paths.XRAY_BIN_ALT);
  const helperPath = path.join(root, 'network');
  fs.writeFileSync(helperPath, helper, {mode: 0o755});

  const commandLog = path.join(root, 'commands.log');
  const shared = String.raw`D="$MOCK_ROOT"; printf '%s\n' "$*" >>"$D/commands.log"`;
  executable(path.join(bin, 'logger'), '#!/bin/sh\nexit 0\n');
  executable(
    path.join(bin, 'stat'),
    String.raw`#!/bin/sh
path=$3
if [ -d "$path" ]; then printf '0 700\n'; else printf '0 600\n'; fi
`
  );
  executable(
    path.join(bin, 'uci'),
    String.raw`#!/bin/sh
if [ "$1" = -q ]; then shift; fi
[ "$1" = get ] || exit 1
case "$2" in
  vasle.main.strict_dns) echo "$V_STRICT_DNS" ;;
  vasle.main.kill_switch) echo "$V_KILL_SWITCH" ;;
  vasle.main.proxy_router) printf '%s\n' "$V_PROXY_ROUTER" ;;
  vasle.main.enabled) printf '%s\n' "$V_ENABLED" ;;
  vasle.main.lan_interface) printf '%s\n' "$V_LAN_INTERFACE" ;;
  vasle.main.fwmark) printf '%s\n' "$V_FWMARK" ;;
  vasle.main.routing_table) printf '%s\n' "$V_ROUTE_TABLE" ;;
  vasle.main.tproxy_port) printf '%s\n' "$V_TPROXY_PORT" ;;
  network.lan.device) printf '%s\n' "$V_LAN_DEVICE" ;;
  network.lan.ifname) printf '%s\n' "$V_LAN_IFNAME" ;;
  *) exit 1 ;;
esac
`
  );
  executable(
    path.join(bin, 'jsonfilter'),
    String.raw`#!/bin/sh
printf '%s\n' "$V_SELECTED_SERVER"
`
  );
  executable(
    path.join(bin, 'ip'),
    String.raw`#!/bin/sh
set -u
${shared}
if [ "$1" = link ]; then exit 0; fi
family=$(printf '%s' "$1" | cut -c 2-); shift
kind=$1; action=$2; shift 2
case "$kind:$action" in
  rule:show)
    cat "$D/rules-$family" 2>/dev/null || {
      if [ "$V_CONFLICT" = 1 ]; then
        printf '0: from all lookup local\n100: from all fwmark 0x1/0x1 lookup 1\n32766: from all lookup main\n32767: from all lookup default\n'
      else
        printf '0: from all lookup local\n32766: from all lookup main\n32767: from all lookup default\n'
      fi
    }
    ;;
  rule:add)
    printf '10000: from all fwmark 0x100/0x100 lookup 100\n' >"$D/rules-$family"
    if [ "$family" = 6 ] && [ "$V_FAIL_AFTER_RULE6_ADD" = 1 ]; then exit 19; fi
    ;;
  rule:del) rm -f "$D/rules-$family" ;;
  route:show)
    if [ "$V_EMPTY_ROUTE_TABLE" = 1 ] && [ ! -f "$D/routes-$family" ]; then printf 'Error: ipv%s: FIB table does not exist.\n' "$([ "$family" = 4 ] && printf 4 || printf 6)"; exit 2; fi
    cat "$D/routes-$family" 2>/dev/null || true
    ;;
  route:add)
    if [ "$family" = 4 ]; then printf 'local default dev lo proto unspec scope host\n' >"$D/routes-$family";
    else printf 'local ::/0 dev lo proto unspec metric 0 pref medium\n' >"$D/routes-$family"; fi
    if [ "$family" = 4 ] && [ "$V_FAIL_AFTER_ROUTE4_ADD" = 1 ]; then exit 19; fi
    ;;
  route:del) rm -f "$D/routes-$family" ;;
  *) exit 1 ;;
esac
`
  );
  if (options.missingNft !== true) {
    executable(
      path.join(bin, 'nft'),
      String.raw`#!/bin/sh
set -u
${shared}
case "$1" in
  -c)
    if grep -q 'create table inet vasle_guard' "$3"; then exit 0; fi
    cp "$3" "$D/candidate.nft"
    [ "$V_REJECT_NFT" = 0 ]
    ;;
  list)
    if [ "$2" = tables ]; then
      if [ -f "$D/guard" ]; then echo "table inet vasle_guard"; fi
      exit 0
    fi
    if [ "$4" = vasle_guard ]; then cat "$D/guard"; exit $?; fi
    [ -f "$D/nft-table" ] || exit 1
    printf 'table inet vasle {\n comment "vasle-managed-v1"\n}\n'
    ;;
  -f)
    if grep -q 'create table inet vasle_guard' "$2"; then cp "$2" "$D/guard"; exit $?; fi
    grep -q 'table inet vasle' "$2" || exit 1
    printf 'owned\n' >"$D/nft-table"
    ;;
  delete)
    if [ "$4" = vasle_guard ]; then rm -f "$D/guard"; exit 0; fi
    rm -f "$D/nft-table"
    ;;
  *) exit 1 ;;
esac
`
    );
  }

  if (options.primaryXray !== false) {
    executable(
      paths.XRAY_BIN,
      '#!/bin/sh\nprintf "%s\\n" "$*" >>"$MOCK_ROOT/xray.log"\nexit 0\n'
    );
  }
  executable(
    paths.XRAY_BIN_ALT,
    '#!/bin/sh\nprintf "%s\\n" "$*" >>"$MOCK_ROOT/xray-alt.log"\nexit 0\n'
  );

  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    MOCK_ROOT: root,
    V_ENABLED: options.enabled ?? '1',
    V_STRICT_DNS: options.strictDns ?? '0',
    V_KILL_SWITCH: options.killSwitch ?? '0',
    V_PROXY_ROUTER: options.proxyRouter ?? '0',
    V_SELECTED_SERVER: options.selectedServer ?? 'server-1',
    V_CONFLICT: options.conflict ?? '0',
    V_LAN_INTERFACE: options.lanInterface ?? '',
    V_FWMARK: options.fwmark ?? '0x100',
    V_ROUTE_TABLE: options.routeTable ?? '100',
    V_TPROXY_PORT: options.tproxyPort ?? '12345',
    V_LAN_IFNAME: options.lanIfname ?? '',
    V_REJECT_NFT: options.rejectNft ?? '0',
    V_FAIL_AFTER_ROUTE4_ADD: options.failAfterRoute4Add ?? '0',
    V_FAIL_AFTER_RULE6_ADD: options.failAfterRule6Add ?? '0',
    V_EMPTY_ROUTE_TABLE: options.emptyRouteTable ?? '0',
    V_LAN_DEVICE: options.lanDevice ?? 'br-lan',
  };
  const runHelper = (
    action:
      | 'start'
      | 'stop'
      | 'status'
      | 'reload'
      | 'reconcile'
      | 'guard'
      | 'release'
  ) => spawnSync('/bin/sh', [helperPath, action], {env, encoding: 'utf8'});

  function prepareXray() {
    fs.writeFileSync(
      paths.DATA_FILE,
      JSON.stringify({selected_server: 'server-1'}),
      {mode: 0o600}
    );
    const config =
      '{"log":{"loglevel":"warning"},"inbounds":[],"outbounds":[]}';
    fs.writeFileSync(paths.XRAY_CONFIG, config, {mode: 0o600});
    fs.mkdirSync(run, {recursive: true, mode: 0o700});
    const hash = crypto.createHash('sha256').update(config).digest('hex');
    const procId = String(process.pid);
    const xrayBinary =
      options.primaryXray === false ? paths.XRAY_BIN_ALT : paths.XRAY_BIN;
    fs.mkdirSync(path.join(proc, procId), {recursive: true});
    const xrayGid = options.xrayGid ?? '1234';
    fs.writeFileSync(
      path.join(proc, procId, 'status'),
      `Gid:\t${xrayGid}\t${xrayGid}\t${xrayGid}\t${xrayGid}\n`
    );
    fs.writeFileSync(
      path.join(proc, procId, 'cmdline'),
      `${xrayBinary} run -c ${paths.XRAY_CONFIG}\0`,
      {mode: 0o600}
    );
    fs.writeFileSync(
      paths.XRAY_READY,
      `selected_server=server-1\nconfig_sha256=${hash}\npid=${procId}\n`,
      {mode: 0o600}
    );
    return {config, hash};
  }

  return {root, paths, env, runHelper, prepareXray, commandLog};
}

test('network helper syntax is valid POSIX shell and dispatch follows function definitions', () => {
  const syntax = spawnSync('sh', ['-n', sourcePath], {encoding: 'utf8'});
  assert.equal(syntax.status, 0, syntax.stderr);
  assert.ok(
    source.lastIndexOf('case "${1:-}"') > source.indexOf('load_policy()')
  );
});

test('disabled by default leaves routing and firewall untouched', (t) => {
  const h = harness(t, {enabled: '0'});
  const result = h.runHelper('start');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
  assert.doesNotMatch(
    fs.readFileSync(h.commandLog, 'utf8'),
    /route add|rule add|\n-f /
  );
});

test('read-only status reports clean direct mode without creating runtime state', (t) => {
  const h = harness(t, {enabled: '0'});
  const result = h.runHelper('status');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'inactive');
  assert.equal(fs.existsSync(h.paths.RUN_DIR), false);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
});

test('read-only status treats OpenWrt missing FIB tables as empty in clean direct mode', (t) => {
  const h = harness(t, {enabled: '0', emptyRouteTable: '1'});
  const result = h.runHelper('status');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'inactive');
  assert.equal(fs.existsSync(h.paths.RUN_DIR), false);
});

test('first activation treats OpenWrt missing FIB tables as empty before adding Vasle routes', (t) => {
  const h = harness(t, {enabled: '1', emptyRouteTable: '1'});
  h.prepareXray();
  const result = h.runHelper('start');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(h.runHelper('status').stdout.trim(), 'active');
});

test('read-only status reports clean cleanup as inactive while interception remains enabled in UCI', (t) => {
  const h = harness(t, {enabled: '1'});
  const result = h.runHelper('status');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'inactive');
  assert.equal(fs.existsSync(h.paths.RUN_DIR), false);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
});

test('read-only status reports unhealthy when nft is unavailable instead of assuming cleanup', (t) => {
  const h = harness(t, {enabled: '1', missingNft: true});
  h.env.PATH = path.join(h.root, 'bin');
  const result = h.runHelper('status');
  assert.equal(result.status, 1);
  assert.equal(result.stdout.trim(), 'unhealthy');
});

test('read-only status reports active only with owned nft, routes, rules, and ready Xray', (t) => {
  const h = harness(t);
  h.prepareXray();
  assert.equal(h.runHelper('start').status, 0);
  const beforeXrayChecks = fs.readFileSync(
    path.join(h.root, 'xray.log'),
    'utf8'
  );
  const beforeCommands = fs.readFileSync(h.commandLog, 'utf8');
  const result = h.runHelper('status');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'active');
  assert.equal(
    fs.readFileSync(path.join(h.root, 'xray.log'), 'utf8'),
    beforeXrayChecks,
    'status must not re-run the Xray config validator'
  );
  const afterCommands = fs
    .readFileSync(h.commandLog, 'utf8')
    .slice(beforeCommands.length);
  assert.doesNotMatch(
    afterCommands,
    /route (?:add|del)|rule (?:add|del)|nft -f|nft delete/
  );
});

test('read-only status flags malformed ownership state and missing routes or rules', (t) => {
  const malformed = harness(t);
  malformed.prepareXray();
  assert.equal(malformed.runHelper('start').status, 0);
  const state = fs
    .readFileSync(malformed.paths.STATE_FILE, 'utf8')
    .replace('pending=none', 'pending=unknown');
  fs.writeFileSync(malformed.paths.STATE_FILE, state, {mode: 0o600});
  const malformedStatus = malformed.runHelper('status');
  assert.equal(malformedStatus.status, 1);
  assert.equal(malformedStatus.stdout.trim(), 'unhealthy');

  const missingRoute = harness(t);
  missingRoute.prepareXray();
  assert.equal(missingRoute.runHelper('start').status, 0);
  fs.rmSync(path.join(missingRoute.root, 'routes-4'));
  const missingRouteStatus = missingRoute.runHelper('status');
  assert.equal(missingRouteStatus.status, 1);
  assert.equal(missingRouteStatus.stdout.trim(), 'unhealthy');

  const missingRule = harness(t);
  missingRule.prepareXray();
  assert.equal(missingRule.runHelper('start').status, 0);
  fs.rmSync(path.join(missingRule.root, 'rules-6'));
  const missingRuleStatus = missingRule.runHelper('status');
  assert.equal(missingRuleStatus.status, 1);
  assert.equal(missingRuleStatus.stdout.trim(), 'unhealthy');
});

test('read-only status distinguishes an in-progress operation', (t) => {
  const h = harness(t);
  fs.mkdirSync(h.paths.RUN_DIR, {recursive: true, mode: 0o700});
  fs.mkdirSync(h.paths.LOCK_DIR, {mode: 0o700});
  const result = h.runHelper('status');
  assert.equal(result.status, 2);
  assert.equal(result.stdout.trim(), 'transitioning');

  const stale = harness(t);
  fs.mkdirSync(stale.paths.RUN_DIR, {recursive: true, mode: 0o700});
  fs.mkdirSync(stale.paths.LOCK_DIR, {mode: 0o700});
  fs.writeFileSync(path.join(stale.paths.LOCK_DIR, 'owner'), 'pid=99999999\n', {
    mode: 0o600,
  });
  const staleResult = stale.runHelper('status');
  assert.equal(staleResult.status, 1);
  assert.equal(staleResult.stdout.trim(), 'unhealthy');
});

test('missing managed Xray readiness fails open without installing interception', (t) => {
  const h = harness(t);
  fs.writeFileSync(h.paths.DATA_FILE, '{"selected_server":"server-1"}', {
    mode: 0o600,
  });
  fs.writeFileSync(h.paths.XRAY_CONFIG, '{"outbounds":[]}', {mode: 0o600});
  const result = h.runHelper('start');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /managed Xray readiness marker/i);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
  assert.doesNotMatch(
    fs.readFileSync(h.commandLog, 'utf8'),
    /route add|rule add| -f /
  );
});

test('LAN DNS enters Xray before the local and private address bypasses by default', (t) => {
  const h = harness(t);
  h.prepareXray();
  const result = h.runHelper('start');
  assert.equal(result.status, 0, result.stderr);
  const candidate = fs.readFileSync(path.join(h.root, 'candidate.nft'), 'utf8');
  assert.match(candidate, /table inet vasle/);
  assert.match(candidate, /comment "vasle-managed-v1"/);
  assert.match(candidate, /iifname "br-lan".*tproxy to :12345.*meta mark/);
  assert.match(candidate, /meta l4proto tcp/);
  assert.match(candidate, /meta l4proto udp/);
  const dns = candidate.indexOf(
    'meta l4proto { tcp, udp } th dport 53 tproxy to :12345'
  );
  assert.ok(dns >= 0 && dns < candidate.indexOf('fib daddr type local return'));
  assert.ok(dns < candidate.indexOf('ip daddr'));
  assert.doesNotMatch(candidate, /th dport 53 return/);
  assert.match(candidate, /fib daddr type local return/);
  assert.match(candidate, /fc00::\/7/);
  assert.match(candidate, /192\.168\.0\.0\/16/);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-4')), true);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-6')), true);
  assert.match(
    fs.readFileSync(path.join(h.root, 'xray.log'), 'utf8'),
    /run -test -c/
  );
  assert.match(result.stdout, /LAN DNS follows normal Xray routing/);
});

test('persisted route intent lets cleanup remove a route added just before an operation failure', (t) => {
  const h = harness(t, {failAfterRoute4Add: '1'});
  h.prepareXray();
  const result = h.runHelper('start');
  assert.notEqual(result.status, 0);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-4')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-6')), false);
  assert.equal(fs.existsSync(h.paths.STATE_FILE), false);
  const commands = fs.readFileSync(h.commandLog, 'utf8');
  assert.match(commands, /route add local 0\.0\.0\.0\/0/);
  assert.match(commands, /route del local 0\.0\.0\.0\/0/);
});

test('persisted rule intent lets cleanup remove a policy rule applied before command failure', (t) => {
  const h = harness(t, {failAfterRule6Add: '1'});
  h.prepareXray();
  const result = h.runHelper('start');
  assert.notEqual(result.status, 0);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-4')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-6')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'rules-4')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'rules-6')), false);
  assert.equal(fs.existsSync(h.paths.STATE_FILE), false);
});

test('a later start drains an interrupted pending route operation before reapplying state', (t) => {
  const h = harness(t);
  h.prepareXray();
  fs.writeFileSync(
    h.paths.STATE_FILE,
    [
      'version=1',
      'interface=br-lan',
      'mark=256',
      'table=100',
      'port=12345',
      'priority=10000',
      'route4=0',
      'rule4=0',
      'route6=0',
      'rule6=0',
      'table_owned=0',
      'pending=route4',
      '',
    ].join('\n'),
    {mode: 0o600}
  );
  fs.writeFileSync(
    path.join(h.root, 'routes-4'),
    'local default dev lo proto unspec scope host\n'
  );
  const result = h.runHelper('start');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-4')), true);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-6')), true);
  assert.equal(fs.existsSync(path.join(h.root, 'rules-4')), true);
  assert.equal(fs.existsSync(path.join(h.root, 'rules-6')), true);
  assert.match(fs.readFileSync(h.paths.STATE_FILE, 'utf8'), /pending=none/);
});

test('network helper uses the runner fallback Xray binary path', (t) => {
  const h = harness(t, {primaryXray: false});
  h.prepareXray();
  const result = h.runHelper('start');
  assert.equal(result.status, 0, result.stderr);
  assert.match(
    fs.readFileSync(path.join(h.root, 'xray-alt.log'), 'utf8'),
    /run -test -c/
  );
});

test('concurrent operations are rejected while a verified helper holds the lock', (t) => {
  const h = harness(t);
  fs.mkdirSync(h.paths.RUN_DIR, {recursive: true, mode: 0o700});
  fs.mkdirSync(h.paths.LOCK_DIR, {mode: 0o700});
  fs.writeFileSync(
    path.join(h.paths.LOCK_DIR, 'owner'),
    `pid=${process.pid}\n`,
    {mode: 0o600}
  );
  fs.mkdirSync(path.join(h.paths.PROC_DIR, String(process.pid)), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(h.paths.PROC_DIR, String(process.pid), 'cmdline'),
    `sh ${path.join(h.root, 'network')} start\0`
  );
  const result = h.runHelper('start');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /another Vasle network operation is in progress/);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);

  // Avoid real delays while checking that stop waits for a verified owner.
  const sleeps = path.join(h.root, 'waits');
  const sleep = path.join(h.root, 'bin', 'sleep');
  fs.writeFileSync(sleep, `#!/bin/sh\necho wait >> "${sleeps}"\n`, {
    mode: 0o700,
  });
  fs.chmodSync(sleep, 0o700);
  for (const action of ['stop', 'release'] as const) {
    fs.writeFileSync(sleeps, '');
    const blocked = h.runHelper(action);
    assert.notEqual(blocked.status, 0);
    assert.match(
      blocked.stderr,
      /another Vasle network operation is in progress/
    );
    assert.equal(fs.readFileSync(sleeps, 'utf8'), 'wait\n'.repeat(10));
    assert.ok(fs.existsSync(path.join(h.paths.LOCK_DIR, 'owner')));
  }

  // The runner completes its stop between the RPC's first and second attempts.
  fs.writeFileSync(
    sleep,
    `#!/bin/sh\nrm -f "${h.paths.LOCK_DIR}/owner"\nrmdir "${h.paths.LOCK_DIR}"\n`
  );
  assert.equal(h.runHelper('release').status, 0);
});

test('invalidated Xray readiness removes only recorded Vasle routing and nft state', (t) => {
  const h = harness(t);
  const ready = h.prepareXray();
  assert.equal(h.runHelper('start').status, 0);
  fs.writeFileSync(h.paths.XRAY_CONFIG, `${ready.config} `, {mode: 0o600});
  const result = h.runHelper('reconcile');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /does not match the active configuration/);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-4')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-6')), false);
  assert.equal(fs.existsSync(h.paths.STATE_FILE), false);
  assert.doesNotMatch(fs.readFileSync(h.commandLog, 'utf8'), /flush ruleset/);
});

test('a policy-routing conflict prevents all Vasle network changes', (t) => {
  const h = harness(t, {conflict: '1'});
  h.prepareXray();
  const result = h.runHelper('start');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /policy rule may conflict/);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
  assert.doesNotMatch(
    fs.readFileSync(h.commandLog, 'utf8'),
    /route add|rule add| -f /
  );
});

test('invalid interface input is rejected before nftables or routes are changed', (t) => {
  const h = harness(t, {lanDevice: 'br-lan;touch /tmp/not-allowed'});
  h.prepareXray();
  const result = h.runHelper('start');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /one safe LAN interface/);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
  assert.doesNotMatch(
    fs.readFileSync(h.commandLog, 'utf8'),
    /route add|rule add| -f /
  );
});

test('rejected nft candidate leaves the network direct', (t) => {
  const h = harness(t, {rejectNft: '1'});
  h.prepareXray();
  const result = h.runHelper('start');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /nftables rejected the Vasle candidate/);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-4')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-6')), false);
  assert.doesNotMatch(
    fs.readFileSync(h.commandLog, 'utf8'),
    /route add|rule add|\n-f /
  );
});

test('stop removes the precise owned state and leaves unrelated nft tables alone', (t) => {
  const h = harness(t);
  h.prepareXray();
  assert.equal(h.runHelper('start').status, 0);
  const priorState = fs.readFileSync(h.paths.STATE_FILE, 'utf8');
  fs.writeFileSync(
    h.paths.STATE_FILE,
    priorState.replace('pending=none\n', ''),
    {mode: 0o600}
  );
  assert.equal(h.runHelper('stop').status, 0);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-4')), false);
  assert.equal(fs.existsSync(path.join(h.root, 'routes-6')), false);
  assert.equal(fs.existsSync(h.paths.STATE_FILE), false);
  assert.doesNotMatch(
    fs.readFileSync(h.commandLog, 'utf8'),
    /flush|delete table inet (?!vasle)/
  );
});

test('router interception marks original outbound packets and exempts the live Xray socket group', (t) => {
  const h = harness(t, {proxyRouter: '1'});
  h.prepareXray();
  const start = h.runHelper('start');
  assert.equal(start.status, 0, start.stdout + start.stderr);
  const candidate = fs.readFileSync(path.join(h.root, 'candidate.nft'), 'utf8');
  assert.match(
    candidate,
    /iifname "lo" meta mark & 0x100 == 0x100 .* tproxy to :12345/
  );
  assert.match(candidate, /type route hook output priority mangle/);
  assert.match(candidate, /meta skgid 1234 return/);
  assert.match(candidate, /ct direction reply return/);
  assert.match(candidate, /th dport 53 return/);
  assert.equal(h.runHelper('stop').status, 0);
  assert.equal(fs.existsSync(path.join(h.root, 'nft-table')), false);
});

test('router interception refuses to install rules when Xray has the wrong socket group', (t) => {
  const h = harness(t, {proxyRouter: '1', xrayGid: '0'});
  h.prepareXray();
  const start = h.runHelper('start');
  assert.notEqual(start.status, 0);
  assert.match(start.stdout + start.stderr, /dedicated socket group/);
  assert.equal(fs.existsSync(path.join(h.root, 'candidate.nft')), false);
});

test('ordinary LAN interception omits router output rules by default', (t) => {
  const h = harness(t);
  h.prepareXray();
  const start = h.runHelper('start');
  assert.equal(start.status, 0, start.stdout + start.stderr);
  const candidate = fs.readFileSync(path.join(h.root, 'candidate.nft'), 'utf8');
  assert.doesNotMatch(candidate, /hook output|iifname "lo"/);
});

test('strict DNS and kill switch survive Xray cleanup until explicit release', (t) => {
  const h = harness(t, {strictDns: '1', killSwitch: '1'});
  h.prepareXray();
  const start = h.runHelper('start');
  assert.equal(start.status, 0, start.stderr);
  assert.doesNotMatch(
    fs.readFileSync(path.join(h.root, 'candidate.nft'), 'utf8'),
    /th dport 53 return/
  );
  const guard = fs.readFileSync(path.join(h.root, 'guard'), 'utf8');
  assert.match(
    guard,
    /priority -151;[\s\S]*th dport 53 meta mark set meta mark & 0xfffffeff/
  );
  assert.match(
    guard,
    /priority -149;[\s\S]*th dport 53 meta mark & 0x100 != 0x100 drop/
  );
  assert.doesNotMatch(guard, /fib daddr type local drop/);
  assert.match(guard, /iifname != "br-lan" return/);
  assert.match(guard, /counter drop/);
  assert.equal(h.runHelper('stop').status, 0);
  assert.equal(h.runHelper('guard').stdout.trim(), 'armed');
  assert.equal(h.runHelper('release').status, 0);
  assert.equal(h.runHelper('guard').stdout.trim(), 'inactive');
});

test('refuses to modify another owner’s guard table', (t) => {
  const h = harness(t, {killSwitch: '1'});
  h.prepareXray();
  const file = path.join(h.root, 'guard');
  fs.writeFileSync(file, 'foreign');
  assert.notEqual(h.runHelper('start').status, 0);
  assert.notEqual(h.runHelper('release').status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), 'foreign');
});
