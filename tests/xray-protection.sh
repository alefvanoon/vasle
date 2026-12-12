#!/bin/sh
# Offline validation only. The synthetic proxy cannot send any packets.
set -eu
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
{
cat <<'UCODE'
function settings() { return { monitor: true, strict_dns: true, tunnel_stats: true }; }
UCODE
sed -n '/^function protectionRules(/,/^function applyXrayOptions(/ { /^function applyXrayOptions(/!p; }' root/usr/share/rpcd/ucode/luci.vasle.uc
cat <<'UCODE'
let candidate = {
	inbounds: [{
		tag: 'vasle-transparent', port: 12345, protocol: 'dokodemo-door',
		settings: {network: 'tcp,udp', followRedirect: true},
		streamSettings: { sockopt: { tproxy: 'tproxy' } }
	}],
	outbounds: [{ tag: 'proxy', protocol: 'blackhole', settings: {} }]
};
applyProtection(candidate);
print(sprintf('%J', candidate));
UCODE
} | "${UCODE:-ucode}" - > "$work/protected.json"
xray run -test -c "$work/protected.json"
