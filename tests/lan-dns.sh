#!/bin/sh
# Linux host only. All interfaces, routes, nftables and DNS sockets are disposable.
set -eu
if [ "${1:-}" != isolated ]; then
	for mode in 0 1; do
		unshare -Urn --map-auto sh "$0" isolated "$mode"
	done
	exit 0
fi
[ "$(ip -o link show | cut -d: -f2)" = ' lo' ] && [ "$(id -u)" = 0 ] || exit 1
[ -z "$(nft list tables)" ] || exit 1
work=$(mktemp -d)
unshare -n sleep 60 & client=$!
trap 'kill "$client" ${local_dns:-} ${upstream:-} ${xr:-} 2>/dev/null || true; rm -rf "$work"' EXIT
lan() { nsenter -t "$client" -n "$@"; }
ip link set lo up
sleep .1
ip link add lan0 type veth peer name client0 netns "$client"
ip link set lan0 up
lan ip link set client0 up
ip addr add 192.168.10.1/24 dev lan0
lan ip addr add 192.168.10.2/24 dev client0
lan ip route add default via 192.168.10.1
ip -6 addr add fd00::1/64 dev lan0 nodad
lan ip -6 addr add fd00::2/64 dev client0 nodad
lan ip -6 route add default via fd00::1
for family in 4 6; do
	ip "-$family" rule add fwmark 256/256 table 100
	ip "-$family" route add local default dev lo table 100
done

sed '/^case "${1:-}" in$/,$d' root/usr/libexec/vasle/network >"$work/functions"
. "$work/functions"
RUN_DIR=$work
LAN_IF=lan0
STRICT_DNS=$2
KILL_SWITCH=1
PROXY_ROUTER=0
write_nft_rules
arm_guard
nft -f "$NFT_FILE"

# Only the proxy outbound reaches the fixture. Strict mode must beat a catch-all block.
{
	echo "function settings() {return {strict_dns:$STRICT_DNS};}"
	sed -n '/^function protectionRules(/,/^function applyXrayOptions(/ { /^function applyXrayOptions(/!p; }' backend/dns-routing.uc
	cat <<'UC'
let candidate = {
	inbounds:[{tag:'vasle-transparent',port:12345,protocol:'dokodemo-door',
		settings:{network:'tcp,udp',followRedirect:true},streamSettings:{sockopt:{tproxy:'tproxy'}}}],
	outbounds:[{tag:'block',protocol:'blackhole'},{tag:'proxy',protocol:'freedom', settings:{redirect:'127.0.0.1:19090'}}],
	routing:{rules:[
		{type:'field', ip:['192.168.0.0/16','fc00::/7'], outboundTag:'block'},
		{type:'field',network:'tcp,udp',outboundTag:settings().strict_dns?'block':'proxy'}
	]}
};
applyProtection(candidate);
// Keep the fixture independent of any host GeoIP files.
for (let rule in candidate.routing.rules)
	if (rule.ip?.[0] == 'geoip:private') rule.ip = ['192.168.0.0/16','fc00::/7'];
print(sprintf('%J',candidate));
UC
} | "${UCODE:-ucode}" - >"$work/config.json"
resolver() {
	# Debug mode serializes TCP sessions, delaying a second query until
	# the previous proxy connection closes. Keep normal worker behavior.
	exec dnsmasq -k -u nobody --log-facility=- -C /dev/null --pid-file= -R -h --port="$1" \
		--address="/demo.test/$2" --txt-record="demo.test,$3"
}
resolver 53 192.0.2.2 local >"$work/local" 2>&1 & local_dns=$!
resolver 19090 192.0.2.1 proxy >"$work/upstream" 2>&1 & upstream=$!
xray run -c "$work/config.json" >"$work/xray" 2>&1 & xr=$!
sleep .5
kill -0 "$local_dns" "$upstream" "$xr"
query() { lan dig +time=1 +tries=1 +short "$1" "@$2" demo.test "$3"; }
for addr in 192.168.10.1 fd00::1 9.9.9.9 2606:4700:4700::1111; do
	for mode in +notcp +tcp; do
		[ "$(query "$mode" "$addr" A)" = 192.0.2.1 ]
		[ "$(query "$mode" "$addr" TXT)" = '"proxy"' ]
	done
done
kill "$xr"
wait "$xr" || true
xr=
if [ "$STRICT_DNS" = 1 ]; then
	if query +tcp 192.168.10.1 A >/dev/null; then exit 1; fi
fi
nft delete table inet vasle
if [ "$STRICT_DNS" = 1 ]; then
	if query +notcp 192.168.10.1 A >/dev/null; then exit 1; fi
fi
release_guard
[ "$(query +notcp 192.168.10.1 A)" = 192.0.2.2 ]
echo "LAN DNS passed with strict_dns=$STRICT_DNS"
