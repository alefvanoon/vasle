#!/bin/sh
# Exercise the packaged RPC code with synthetic profiles and no network.
set -eu
{
cat <<'UCODE'
let DATA_FILE = 'db', reply = '', captured = null, routed = false, state = 'active';
let db = { selected_server: 'other', servers: [
	{ id: 'test', name: 'Test', address: '192.0.2.1', port: 443, protocol: 'vless',
	  network: 'tcp', security: 'tls', userId: 'fixture', latency: 1, availability: 'available' }
] };
function readJson(path, fallback) { return json(sprintf('%J', db)); }
function saveJson(path, data) { db = data; return true; }
function settings() { return {proxy_router: routed}; }
function transparentState() { return {state}; }
function readfile(path) { return ''; }
function shellquote(value) { return value; }
function writePrivateTemp(text, prefix, suffix) { captured = json(text); return 'probe' + suffix; }
function unlink(path) { assert(path == 'probe.json'); }
function readCommand(command) {
	assert(command == '/usr/libexec/vasle/real-delay probe.json connectivitycheck.gstatic.com 19096 ' + (routed && state == 'active' ? 'routed' : 'normal') + ' 2>/dev/null');
	return reply;
}
UCODE
sed -n '/^function newData(/,$p' backend/storage.uc
sed -n '/^function parseIpv4(/,/^}/p; /^function parseIpv6Group(/,/^}/p; /^function parseIpv6(/,/^}/p' backend/validation.uc
sed -n '1,/^function cleanServer(/{ /^function cleanServer(/!p; }' backend/profiles.uc
sed -n '/^function probeTargets(/,/^}/p' backend/dns-routing.uc
sed -n '/^function outboundFor(/,/^}/p' backend/activation.uc
sed -n '1,/^function diagnostics(/{ /^function diagnostics(/!p; }' backend/diagnostics.uc
cat <<'UCODE'
let req = {args: { id: 'test' }};
assert(loadData().servers[0].latency == null);
routed = true;
state = 'unhealthy';
assert(testLatency(req).error && !captured);
state = 'active';
reply = 'isolation';
assert(testLatency(req).error && db.selected_server == 'other');
reply = '204 0.123600';
assert(testLatency(req).latency == 124 && db.selected_server == 'other');
state = 'inactive';
assert(testLatency(req).latency == 124);
routed = false;
assert(testLatency(req).latency == 124);
assert(loadData().servers[0].latency == 124 && db.selected_server == 'other');
assert(length(captured.outbounds) == 1 && captured.outbounds[0].settings.vnext[0].users[0].id == 'fixture');
assert(captured.inbounds[0].listen == '127.0.0.1' && captured.inbounds[0].settings.port == 443);
for (let failed in ['failed', '200 0.010000', '302 0.000100', '204 invalid']) {
	reply = failed;
	assert(testLatency(req).availability == 'unavailable' && db.servers[0].latency == null);
}
reply = '';
assert(testLatency(req).error);
print('Real Delay RPC scenarios passed\n');
UCODE
} | "${UCODE:-ucode}" -
