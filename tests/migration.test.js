'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const repo = path.resolve(__dirname, '..');
const script = path.join(repo, 'root/usr/libexec/vasle/migrate');

function makeFixture(t, { data, legacyConfig, vasleConfig, existingData } = {}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vasle-migration-test-'));
	const etcConfig = path.join(root, 'etc/config');
	const legacyDataPath = path.join(root, 'etc/vpn-manager/data.json');
	const dataPath = path.join(root, 'etc/vasle/data.json');
	const bin = path.join(root, 'bin');
	fs.mkdirSync(etcConfig, { recursive: true });
	fs.mkdirSync(path.dirname(legacyDataPath), { recursive: true });
	fs.mkdirSync(path.dirname(dataPath), { recursive: true });
	fs.mkdirSync(bin, { recursive: true });
	fs.mkdirSync(path.join(root, 'var/lock'), { recursive: true });
	if (legacyConfig !== null)
		fs.writeFileSync(path.join(etcConfig, 'vpn_manager'), legacyConfig ?? "config vpn_manager 'main'\n\toption provider 'xray'\n\toption autoconnect '1'\n\toption refresh_hours '12'\n\toption auto_update '0'\n\toption public_ip '1'\n");
	if (data !== null)
		fs.writeFileSync(legacyDataPath, data ?? JSON.stringify({ subscriptions: [], servers: [], selected_server: null }));
	if (vasleConfig !== null)
		fs.writeFileSync(path.join(etcConfig, 'vasle'), vasleConfig ?? "config vasle 'main'\n\toption provider 'direct'\n\toption enabled '0'\n\toption autoconnect '0'\n\toption refresh_hours '6'\n\toption auto_update '0'\n\toption public_ip '0'\n");
	if (existingData !== undefined)
		fs.writeFileSync(dataPath, typeof existingData == 'string' ? existingData : JSON.stringify(existingData));

	fs.writeFileSync(path.join(bin, 'jsonfilter'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
const file = args[args.indexOf('-i') + 1];
const mode = args.includes('-t') ? '-t' : '-e';
const expression = args[args.indexOf(mode) + 1];
let data;
try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { process.exit(1); }
function lookup(expr) {
  if (expr === '@') return [data];
  const m = expr.match(/^@\\.(subscriptions|servers)(?:\\[\\*\\])?(?:\\.(id|protocol))?$/);
  if (m) {
    let values = data[m[1]];
    if (expr.includes('[*]')) values = values;
    else values = [values];
    if (m[2]) values = values.map(v => v && v[m[2]]);
    return values;
  }
  const field = expr.match(/^@\\.(selected_server|original_outbound|xray_options|xray_baseline)$/);
  if (field) return Object.hasOwn(data, field[1]) ? [data[field[1]]] : [];
  return [];
}
const values = lookup(expression);
if (!values.length) process.exit(1);
if (mode === '-t') {
  const types = values.map(v => {
    if (v === null) return 'null';
    else if (Array.isArray(v)) return 'array';
    else if (typeof v === 'object') return 'object';
    else if (typeof v === 'string') return 'string';
    else if (typeof v === 'boolean') return 'boolean';
    else if (typeof v === 'number') return 'number';
  }).filter(Boolean);
  if (types.length) console.log(types.join(String.fromCharCode(92) + ' '));
} else {
  for (const v of values) {
    if (v === null) console.log('null');
    else if (typeof v === 'string') console.log(v);
    else console.log(JSON.stringify(v));
  }
}
`);
	fs.writeFileSync(path.join(bin, 'uci'), `#!/bin/sh
set -eu
conf=
while [ "$#" -gt 0 ]; do
  case "$1" in
    -c) conf=$2; shift 2 ;;
    -q) shift ;;
    *) break ;;
  esac
done
op=$1; shift
file=
case "$conf:$op" in
  *:/export) : ;;
esac
case "$op" in
  export)
    pkg=$1
    file="$conf/$pkg"
    [ -f "$file" ] || exit 1
    grep -q "^config $pkg 'main'$" "$file" || exit 1
    cat "$file"
    ;;
  get)
    key=$1
    package=$(printf '%s' "$key" | cut -d. -f1)
    section=$(printf '%s' "$key" | cut -d. -f2)
    option=$(printf '%s' "$key" | cut -d. -f3)
    file="$conf/$package"
    [ -f "$file" ] || exit 1
    if [ "$package" = vasle ] && [ -f "$VASLE_MIGRATION_TEST_ROOT/vasle.overrides" ]; then
      override=$(awk -F= -v key="$key" '$1 == key { value = $2 } END { print value }' "$VASLE_MIGRATION_TEST_ROOT/vasle.overrides")
      if [ -n "$override" ]; then printf '%s\n' "$override"; exit 0; fi
    fi
    awk -v section="$section" -v option="$option" '
      /^config / { active = ($3 == "\\047" section "\\047") }
      active && $1 == "option" && $2 == option { gsub(/\\047/, "", $3); print $3; exit }
    ' "$file"
    ;;
  set)
    printf '%s\n' "$1" >> "$VASLE_UCI_CALL_LOG"
    printf '%s\n' "$1" >> "$VASLE_MIGRATION_TEST_ROOT/vasle.overrides"
    ;;
  commit)
    printf 'commit:%s\n' "$1" >> "$VASLE_UCI_CALL_LOG"
    ;;
  *) exit 2 ;;
esac
`);
	for (const name of ['jsonfilter', 'uci'])
		fs.chmodSync(path.join(bin, name), 0o755);
	const callLog = path.join(root, 'uci-calls.log');
	const env = {
		...process.env,
		PATH: `${bin}:${process.env.PATH}`,
		VASLE_MIGRATION_TEST_MODE: '1',
		VASLE_MIGRATION_TEST_ROOT: root,
		VASLE_UCI_CALL_LOG: callLog
	};
	t.after(() => fs.rmSync(root, { recursive: true, force: true }));
	return { root, dataPath, legacyDataPath, env, callLog };
}

function run(fixture) {
	return spawnSync('/bin/sh', [script], { encoding: 'utf8', env: fixture.env });
}

function fixtureData() {
	return JSON.stringify({
		subscriptions: [ { id: 'sub-1', name: 'Example subscription', url: 'https://example.invalid/sub', enabled: true, updated_at: 4 } ],
		servers: [
			{ id: 'node-1', subscription_id: 'sub-1', name: 'Example VMess', protocol: 'vmess', userId: 'fixture-uuid', address: 'vpn.example.invalid', port: 443, network: 'ws', security: 'tls' },
			{ id: 'node-2', subscription_id: 'sub-1', name: 'Example VLESS', protocol: 'vless', userId: 'fixture-uuid-2', address: 'vpn2.example.invalid', port: 8443, network: 'tcp', security: 'tls' }
		],
		selected_server: 'node-1',
		xray_options: { dns: { mode: 'doh', servers: [ 'https://dns.example.invalid/dns-query' ] }, routing: { rules: [ { domain: [ 'domain:example.ir' ], outboundTag: 'direct' } ] } }
	});
}

test('migrates valid legacy data and scalar preferences, preserving raw backups and leaving networking alone', t => {
	const oldData = fixtureData();
	const f = makeFixture(t, { data: oldData });
	const result = run(f);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(fs.readFileSync(f.dataPath, 'utf8'), oldData);
	assert.equal(fs.readFileSync(path.join(f.root, 'etc/vasle/migration/v1/vpn_manager.data.json'), 'utf8'), oldData);
	assert.equal(fs.statSync(path.join(f.root, 'etc/vasle/migration/v1/vpn_manager.data.json')).mode & 0o777, 0o600);
	assert.equal(fs.readFileSync(f.legacyDataPath, 'utf8'), oldData);
	assert.match(fs.readFileSync(path.join(f.root, 'etc/vasle/migration/v1/state'), 'utf8'), /data=imported/);
	const calls = fs.readFileSync(f.callLog, 'utf8');
	assert.match(calls, /vasle\.main\.provider=xray/);
	assert.match(calls, /vasle\.main\.autoconnect=1/);
	assert.match(calls, /vasle\.main\.refresh_hours=12/);
	assert.match(calls, /vasle\.main\.public_ip=1/);
	assert.doesNotMatch(calls, /vasle\.main\.enabled=/);
});

test('completed migration is idempotent and does not overwrite later Vasle data', t => {
	const f = makeFixture(t, { data: fixtureData() });
	assert.equal(run(f).status, 0);
	const laterData = JSON.stringify({ subscriptions: [], servers: [], selected_server: null });
	fs.writeFileSync(f.dataPath, laterData);
	const second = run(f);
	assert.equal(second.status, 0, second.stderr);
	assert.equal(fs.readFileSync(f.dataPath, 'utf8'), laterData);
	assert.match(second.stdout, /already completed/);
});

test('imports legacy profiles over the package-provided empty data file', t => {
	const oldData = fixtureData();
	const packageDefaults = { subscriptions: [], servers: [], selected_server: null, xray_options: null };
	const f = makeFixture(t, { data: oldData, existingData: packageDefaults });
	const result = run(f);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(fs.readFileSync(f.dataPath, 'utf8'), oldData);
	assert.equal(fs.readFileSync(path.join(f.root, 'etc/vasle/migration/v1/vpn_manager.data.json'), 'utf8'), oldData);
	assert.match(fs.readFileSync(path.join(f.root, 'etc/vasle/migration/v1/state'), 'utf8'), /data=imported/);
});

test('rejects malformed or structurally invalid legacy JSON before copying it', t => {
	for (const bad of [ '{not json', JSON.stringify({ subscriptions: {}, servers: [] }), JSON.stringify({ subscriptions: [ { id: '../bad' } ], servers: [] }) ]) {
		const f = makeFixture(t, { data: bad });
		const result = run(f);
		assert.notEqual(result.status, 0);
		assert.equal(fs.existsSync(path.join(f.root, 'etc/vasle/migration/v1/vpn_manager.data.json')), false);
		assert.equal(fs.existsSync(path.join(f.root, 'etc/vasle/migration/v1/state')), false);
		assert.equal(fs.existsSync(f.dataPath), false);
	}
});

test('preserves both versions and stops if Vasle already has profiles', t => {
	const oldData = fixtureData();
	const current = JSON.stringify({ subscriptions: [ { id: 'current', name: 'Keep me' } ], servers: [], selected_server: null });
	const f = makeFixture(t, { data: oldData, existingData: current });
	const result = run(f);
	assert.equal(result.status, 73);
	assert.equal(fs.readFileSync(f.dataPath, 'utf8'), current);
	assert.equal(fs.readFileSync(path.join(f.root, 'etc/vasle/migration/v1/vpn_manager.data.json'), 'utf8'), oldData);
	assert.equal(fs.existsSync(path.join(f.root, 'etc/vasle/migration/v1/state')), false);
});

test('does not follow a symlink at the Vasle data path', t => {
	const f = makeFixture(t, { data: fixtureData() });
	const target = path.join(f.root, 'elsewhere.json');
	fs.writeFileSync(target, '{"untouched":true}');
	fs.symlinkSync(target, f.dataPath);
	const result = run(f);
	assert.notEqual(result.status, 0);
	assert.equal(fs.readFileSync(target, 'utf8'), '{"untouched":true}');
});

test('does not follow a symlink at the versioned migration backup path', t => {
	const f = makeFixture(t, { data: fixtureData() });
	const versionedPath = path.join(f.root, 'etc/vasle/migration/v1');
	const target = path.join(f.root, 'elsewhere');
	fs.mkdirSync(path.dirname(versionedPath), { recursive: true });
	fs.mkdirSync(target);
	fs.symlinkSync(target, versionedPath);
	const result = run(f);
	assert.notEqual(result.status, 0);
	assert.equal(fs.readdirSync(target).length, 0);
	assert.equal(fs.existsSync(f.dataPath), false);
});
