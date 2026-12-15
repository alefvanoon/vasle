#!/bin/sh
# Exercise production probe decisions without network access or service changes.
set -eu
{
cat <<'UCODE'
let cfg = { monitor: true, enabled: true, provider: 'xray', fallback: 'backup', started_at: 10, strict_dns: true };
let selected = 'first', stored = {}, probes = [], attempts = 0, clock = 1000, active = true;
function settings() { return cfg; }
function loadData() { return {selected_server: selected, servers: [{id: selected}, {id: 'backup'}]}; }
function validId(id) { return !!id; }
function validServer(server) { return true; }
function readJson(path, fallback) { return stored; }
function saveJson(path, state) { stored = state; return true; }
function serviceRunning(name) { return active; }
function transparentState() { return { active, partial: false, state: active ? 'active' : 'inactive' }; }
function readCommand(command) {
	assert(index(command, '--connect-to connectivitycheck.gstatic.com:443:127.0.0.1:19091') >= 0 ||
	       index(command, '--connect-to cp.cloudflare.com:443:127.0.0.1:19094') >= 0);
	return shift(probes) || '';
}
function selectServer(request) { attempts++; selected = request.args.id; return {result: true}; }
function init_action(service, action) { attempts++; active = true; return 0; }
function waitManagedXray() { return true; }
function waitForRouting() { return active; }
UCODE
sed -n '/^function protectionRules(/,/^function applyXrayOptions(/ { /^function applyXrayOptions(/!p; }' root/usr/share/rpcd/ucode/luci.vasle.uc
sed -n '/^function tunnelCounters(/,/^}/p' root/usr/share/rpcd/ucode/luci.vasle.uc
cat <<'UCODE'
function managedXrayRunning() { return active; }
function setSetting(key, value) { cfg[key] = value == '1'; return true; }
function xrayConfig() { return null; }
UCODE
sed -n '/^function tunnelHealthy(/,/^function setRouterProxy(/ { /^function setRouterProxy(/!p; }' root/usr/share/rpcd/ucode/luci.vasle.uc | sed 's/let now = time()/let now = clock/'
cat <<'UCODE'
let candidate = { inbounds: [{tag:'vasle-transparent'}], routing: {rules:[{outboundTag:'direct'}]} };
assert(setTunnelStats({args:{enabled:true}}).error);
assert(setTunnelStats({args:{enabled:'1'}}).error);
let up = { name:'outbound>>>proxy>>>traffic>>>uplink', value:'123' };
let down = { name:'outbound>>>proxy>>>traffic>>>downlink', value:234 };
let direct = { name:'outbound>>>direct>>>traffic>>>uplink', value:999 };
function counts(items) { return tunnelCounters(sprintf('%J', {stat:items})); }
assert(counts([up, direct, down]).upload == 123 && counts([down, up]).download == 234);
assert(!counts([up, direct]) && !counts([down, down, up]) && !tunnelCounters('broken'));
up.value = -1;
assert(!counts([down, up]));
applyProtection(candidate);
assert(!candidate.api);
cfg.tunnel_stats = true;
candidate.policy = {system:{statsInboundUplink:true}};
applyProtection(candidate);
assert(candidate.api.listen == '127.0.0.1:19095' && candidate.api.services[0] == 'StatsService');
assert(candidate.policy.system.statsOutboundDownlink && candidate.policy.system.statsOutboundUplink);
cfg.tunnel_stats = false;
applyProtection(candidate);
assert(!candidate.api && candidate.policy.system.statsInboundUplink && !candidate.policy.system.statsOutboundUplink);
candidate.api = {tag:'other'};
cfg.tunnel_stats = true;
applyProtection(candidate);
assert(candidate.api.tag == 'other');
cfg.tunnel_stats = false;
applyProtection(candidate);
applyProtection(candidate);
assert(length(candidate.inbounds) == 3 && candidate.inbounds[1].listen == '127.0.0.1');
assert(candidate.inbounds[2].listen == '127.0.0.1' && candidate.inbounds[2].port == 19094);
assert(length(candidate.routing.rules) == 4 && candidate.routing.rules[1].port == '53');
assert(candidate.routing.rules[1].outboundTag == 'vasle-dns');
assert(candidate.routing.rules[2].inboundTag[0] == candidate.dns.tag && candidate.routing.rules[2].outboundTag == 'proxy');
assert(length(candidate.outbounds) == 1 && candidate.outbounds[0].protocol == 'dns');
assert(candidate.outbounds[0].streamSettings.sockopt.dialerProxy == 'proxy' && candidate.dns.servers[0] == '1.1.1.1');
cfg.monitor = false;
cfg.strict_dns = false;
applyProtection(candidate);
assert(length(candidate.inbounds) == 1 && length(candidate.routing.rules) == 2);
assert(candidate.routing.rules[0].ip[0] == 'geoip:private');
assert(candidate.routing.rules[1].outboundTag == 'direct');
assert(length(candidate.outbounds) == 1 && candidate.outbounds[0].protocol == 'freedom');
assert(candidate.outbounds[0].streamSettings.sockopt.dialerProxy == 'proxy' && candidate.outbounds[0].settings.redirect == '1.1.1.1:53');
healthCheck();
assert(!stored.checked);
cfg.monitor = true;
function tick() { clock += 60; assert(healthCheck().result); }
tick();
healthCheck();
assert(stored.failures == 1);
probes = ['503', '204'];
tick();
assert(stored.failures == 0 && stored.verified);
tick(); tick();
assert(attempts == 0);
tick();
assert(attempts == 2 && selected == 'first');
assert(!stored.verified && stored.status == 'Original server reselected. Tunnel probe failed');
tick(); tick(); tick(); tick();
assert(attempts == 2);
probes = ['503', '503', '204'];
tick();
assert(attempts == 3 && selected == 'backup' && stored.status == 'Fallback verified');
tick(); tick(); tick();
assert(attempts == 3);
tick(); tick();
assert(attempts == 4 && stored.status == 'Xray restarted. Tunnel probe failed');
active = false;
probes = ['204'];
clock += 300;
tick(); tick(); tick();
assert(active && stored.status == 'Routing restarted. Tunnel verified');
cfg.fallback = 'deleted';
probes = ['503', '503', '503', '503', '503', '503', '204'];
clock += 300;
tick(); tick(); tick();
assert(stored.status == 'Xray restarted. Tunnel verified');
cfg.enabled = false;
let last = stored.checked;
tick();
assert(last == stored.checked);
active = false;
cfg.provider = 'direct';
assert(setTunnelStats({args:{enabled:true}}).result && cfg.tunnel_stats);
assert(setTunnelStats({args:{enabled:false}}).result && !cfg.tunnel_stats);
print('Protection and health scenarios passed\n');
UCODE
} | "${UCODE:-ucode}" -
