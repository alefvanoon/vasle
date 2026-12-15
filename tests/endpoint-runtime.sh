#!/bin/sh
# Exercise the real endpoint builder with deterministic BusyBox DNS responses.
set -eu
{
cat <<'UC'
let wan = '', systemDns = '', calls = [], answers = {};
function readfile(path) { return path == '/etc/resolv.conf' ? systemDns : wan; }
function shellquote(value) { return value; }
function readCommand(cmd) {
	push(calls, cmd);
	for (let resolver, response in answers)
		if (index(cmd, ' ' + resolver + ' ') >= 0)
			return 'Server: resolver\nAddress: 192.0.2.53:53\n' + response;
	return '';
}
UC
sed -n '/^function parseIpv4(/,/^}/p; /^function parseIpv6Group(/,/^}/p; /^function parseIpv6(/,/^}/p' backend/validation.uc
sed -n '/^function resolveServerAddress(/,/^}/p' backend/profiles.uc
sed -n '/^function outboundFor(/,/^}/p' backend/activation.uc
cat <<'UC'
let server = {protocol:'vless',network:'tcp',security:'tls',port:443,userId:'fixture',address:'vpn.test'};
let ipv6 = 'Name: vpn.test\nAddress: 2001:db8::1\n';
let ipv4 = 'Name: vpn.test\nAddress: 192.0.2.9\n';
wan = 'nameserver 192.0.2.53';
answers['192.0.2.53'] = ipv6;
let result = outboundFor(server);
assert(!result.error && result.settings.vnext[0].address == '2001:db8::1');
assert(index(calls[0], '-type=AAAA') >= 0);
assert(result.streamSettings.tlsSettings.serverName == 'vpn.test');
systemDns = 'nameserver 127.0.0.1';
answers['127.0.0.1'] = ipv4;
answers['192.0.2.53'] = ipv6 + ipv4;
assert(resolveServerAddress(server.address) == '192.0.2.9' && length(calls) == 2);
answers['192.0.2.53'] = 'Name: vpn.test\nAddress: 999.0.0.1\n';
assert(resolveServerAddress(server.address) == '192.0.2.9');
wan = '';
assert(resolveServerAddress(server.address) == '192.0.2.9');
answers['127.0.0.1'] = 'Name: vpn.test\nAddress 1: 192.0.2.10 vpn.test\n';
assert(resolveServerAddress(server.address) == '192.0.2.10');
systemDns = '';
assert(resolveServerAddress(server.address) == '192.0.2.10');
answers['127.0.0.1'] = 'NXDOMAIN';
assert(outboundFor(server).error);
calls = [];
assert(resolveServerAddress('192.0.2.1') == '192.0.2.1' && !length(calls));
print('Endpoint DNS scenarios passed\n');
UC
} | "${UCODE:-ucode}" -
