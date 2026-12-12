#!/bin/sh
# Run the production provider functions with isolated in-memory dependencies.
set -eu
{
cat <<'UCODE'
const X_CONFIG = 'mock', ARMAN_CONFIG = 'mock-core';
let cfg, running, core, config, failure, starts, boot;
function reset() {
	cfg = { provider: 'xray', started_at: 20, enabled: true, autoconnect: true };
	running = true;
	core = false;
	config = 'old';
	failure = '';
	starts = 0;
	boot = 'xray';
}
function settings() { return { ...cfg }; }
function cursor() {
	let pending = {};
	return {
		get: function() { return true; },
		set: function(a, b, key, value) { pending[key] = value; return true; },
		commit: function() {
			if (failure == 'commit') { failure = ''; return false; }
			cfg.provider = pending.provider;
			cfg.started_at = +pending.started_at;
			cfg.autoconnect = pending.autoconnect == '1';
			return true;
		}
	};
}
function armanAvailable() { return true; }
function armanRequest(method, path, body) { core = body.on; return {}; }
function init_action() { return 0; }
function serviceRunning(name) { return name == 'arman-vpn' ? core : running; }
function transparentState() { return { active: running, partial: failure == 'partial' }; }
function readfile() { return config; }
function lstat() { return config != null; }
function access() { return config != null; }
function unlink() { config = null; return true; }
function atomicWrite(path, value) { if (failure == 'restore') return false; config = value; return true; }
function readJson() { return { proxy: {} }; }
function loadData() { return { servers: [{id: 'example'}], selected_server: 'example' }; }
function validServer() { return true; }
function outboundFor() { return {}; }
function applyOutbound() { config = 'new'; return failure == 'apply' ? { error: 'apply failed' } : {}; }
function releaseProtection() { return true; }
function stopTransparentProxy() { running = false; cfg.enabled = false; return {}; }
function runXrayProxy() {
	starts++;
	if (failure == 'start' && starts == 1) return { error: 'start failed' };
	running = true; cfg.enabled = true; return {};
}
function syncBootProvider(provider) {
	if (provider == 'firefox' && (failure == 'boot' || failure == 'restore'))
		return { error: 'boot failed' };
	boot = provider;
	return {};
}
UCODE
sed -n '/^function saveProviderState(/,/^function serviceAction(/ { /^function serviceAction(/!p; }' root/usr/share/rpcd/ucode/luci.vasle.uc
cat <<'UCODE'
function choose(name) { return setProvider({ args: {provider: name} }); }
for (let fault in ['start', 'boot', 'commit', 'apply']) {
	reset();
	failure = fault;
	assert(choose('firefox').error, fault);
	assert(cfg.provider == 'xray' && cfg.started_at == 20 && cfg.autoconnect && cfg.enabled, fault);
	assert(boot == 'xray' && running && !core && config == 'old', fault);
}
reset();
failure = 'restore';
assert(match(choose('firefox').error, /could not be recovered/) && !running && !core);
reset();
failure = 'partial';
assert(choose('firefox').error && !core && config == 'old' && starts == 0);
reset();
assert(choose('firefox').result && core && running && boot == 'firefox');
assert(choose('xray').result && !core && running && boot == 'xray');
failure = 'commit';
assert(choose('direct').error && !running && boot == 'direct');
print('Provider recovery scenarios passed\n');
UCODE
} | "${UCODE:-ucode}" -
