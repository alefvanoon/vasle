#!/bin/sh
# Sourced only inside the disposable OpenWrt VM. No external interfaces.
[ -b /dev/vdb ] && [ -n "${good:-}" ] && [ "$(ls /sys/class/net)" = lo ] || exit 1
stage=setup
trap 'echo "VM failed at $stage"' EXIT
apk --no-progress --no-network --repositories-file /dev/null -X /tmp/base/packages.adb -X /tmp/packages/packages.adb -X /tmp/kmods/packages.adb add kmod-veth v2ray-geoip
net=/usr/libexec/vasle/network
data=/etc/vasle/data.json
health=/var/run/vasle/health.json
res=/tmp/resolv.conf.d/resolv.conf.auto
rpc() {
	response=$(ubus -t 90 call luci.vasle "$@")
	if ! [ "$(jsonfilter -s "$response" -e '@.result')" = true ]; then
		jsonfilter -s "$response" -e '@.error'
		return 1
	fi
}
pid() { sed -n 's/^pid=//p' /var/run/vasle/xray.ready; }
lan() { ip netns exec client "$@"; }
query() { lan nslookup -type=A -timeout=2 -retry=1 local.test "$1" 2>/dev/null | grep -Fx "Address: $2"; }
check_active() {
	[ "$($net status)" = active ]
	[ "$($net guard)" = armed ]
	kill -0 "$(pid)"
}
# The test WAN owns the public-looking address entirely inside this VM.
# This lets a non-exempt destination exercise the guard's forward hook.
ip link add br-lan type bridge
ip link set br-lan up
ip netns add client
ip link add client0 type veth peer name client1
ip link set client1 netns client
ip link set client0 master br-lan
ip link set client0 up
ip addr add 192.168.10.1/24 dev br-lan
ip -6 addr add fd00::1/64 dev br-lan nodad
lan ip link set lo up
lan ip link set client1 up
lan ip addr add 192.168.10.2/24 dev client1
lan ip -6 addr add fd00::2/64 dev client1 nodad
lan ip route add default via 192.168.10.1
lan ip -6 route add default via fd00::1
ip netns add wan
ip link add wan0 type veth peer name wan1
ip link set wan1 netns wan
ip link set wan0 up
ip addr add 198.51.100.1/24 dev wan0
ip netns exec wan ip link set wan1 up
ip netns exec wan ip addr add 198.51.100.2/24 dev wan1
ip netns exec wan ip addr add 1.1.1.1/32 dev wan1
ip netns exec wan ip route add default via 198.51.100.1
ip route add 1.1.1.1/32 via 198.51.100.2
uci add_list firewall.@zone[0].device=br-lan
uci add_list firewall.@zone[1].device=wan0
uci commit firewall
fw4 reload >/dev/null 2>&1
/etc/init.d/dnsmasq stop
for n in $(seq 1 10); do
	pidof dnsmasq >/dev/null || break
	sleep 1
done
dnsmasq -C /dev/null -R -h --address=/vpn.test/127.0.0.1 --address=/ipv6.test/fd00::7 --address=/local.test/192.0.2.33 -x /tmp/local.pid
dnsmasq -C /dev/null -R -h --address=/local.test/192.0.2.44 -p 19090 -x /tmp/remote.pid
mkdir -p /tmp/resolv.conf.d
cat >/tmp/hop.json <<JSON
{"inbounds":[{"listen":"127.0.0.1","port":19100,"protocol":"vless","settings":{"clients":[{"id":"$good"},{"id":"$candidate"}],"decryption":"none"}}],
"routing":{"rules":[{"type":"field","port":53,"outboundTag":"dns"}]},
"outbounds":[
{"protocol":"freedom","settings":{"finalRules":[{"action":"allow","network":"tcp","ip":["192.0.2.1"]}],"redirect":"192.0.2.1:19443"}},
{"tag":"dns","protocol":"freedom","settings":{"finalRules":[{"action":"allow","network":"tcp,udp","ip":["192.0.2.1"]}],"redirect":"192.0.2.1:19090"}}]}
JSON
xray run -c /tmp/hop.json >/tmp/hop.log 2>&1 &
cat >"$data" <<JSON
{"selected_server":"active","servers":[
{"id":"active","name":"Active","address":"vpn.test","port":19100,"protocol":"vless","network":"tcp","security":"none","userId":"$good"},
{"id":"v6","name":"IPv6","address":"ipv6.test","port":19100,"protocol":"vless","network":"tcp","security":"none","userId":"$good"},
{"id":"backup","name":"Backup","address":"vpn.test","port":19100,"protocol":"vless","network":"tcp","security":"none","userId":"$candidate"},
{"id":"bad","name":"Offline","address":"vpn.test","port":19101,"protocol":"vless","network":"tcp","security":"none","userId":"$bad"}]}
JSON
chmod 600 "$data"
uci set vasle.main.proxy_router=1
uci set vasle.main.lan_interface=br-lan
uci set vasle.main.monitor=1
uci set vasle.main.kill_switch=1
uci set vasle.main.strict_dns=1
uci commit vasle
three_failures() {
	for n in 1 2 3; do
		# Advance only the polling gate. Keep retry time and failure counts.
		if [ -f "$health" ]; then sed -i 's/"checked": *[0-9]*/"checked": 0/' "$health"; fi
		rpc healthCheck
		if [ "$n" -lt 3 ]; then
			[ "$(jsonfilter -i "$health" -e '@.failures')" = "$n" ]
		fi
	done
	jsonfilter -i "$health" -e '@.status'
}
management() {
	code=$(lan curl -q --silent --max-time 5 -o /dev/null -w '%{http_code}' http://192.168.10.1/)
	case "$code" in 200|301|302|307|308) return 0 ;; *) return 1 ;; esac
}
tunnel() {
	code=$(lan curl -q --silent --max-time 6 --resolve connectivitycheck.gstatic.com:443:1.1.1.1 \
		-o /dev/null -w '%{http_code}' https://connectivitycheck.gstatic.com/generate_204)
	[ "$code" = 204 ]
}
stage=baseline
lan ping -c1 -W2 1.1.1.1 >/dev/null
query 192.168.10.1 192.0.2.33
management
echo 'VM direct LAN and WAN passed'
stage=cron
rpc setProtection '{"monitor":true,"strict_dns":true,"kill_switch":true,"fallback":""}'
[ "$(grep -c 'vasle tunnel health' /etc/crontabs/root)" = 1 ]
/etc/init.d/cron running
# Subsequent rounds are invoked by the fixture to avoid timing races.
/etc/init.d/cron stop
echo 'VM monitor schedule passed'
stage=bootstrap
echo "VM selecting IPv6"
echo 'nameserver 127.0.0.1' >"$res"
rpc selectServer '{"id":"v6"}'
grep -q 'fd00::7' /etc/vasle/xray.json
: >"$res"
echo "VM selecting via system DNS"
rpc selectServer '{"id":"active"}'
echo 'VM IPv6-only and empty WAN resolver selection passed'
echo 'nameserver 127.0.0.1' >"$res"
stage=start
rpc serviceAction '{"action":"start"}'
check_active
echo 'VM RPC startup passed'
stage=lan-https
management
tunnel
echo 'VM LAN management and transparent HTTPS passed'
stage=strict
query 192.168.10.1 192.0.2.44
query fd00::1 192.0.2.44
rpc healthCheck
grep -q 'Healthy' "$health"
echo 'VM strict LAN DNS and monitor passed'
stage=delay
old=$(pid)
reply=$(ubus -t 25 call luci.vasle testLatency '{"id":"backup"}')
[ "$(jsonfilter -s "$reply" -e '@.availability')" = available ]
[ "$(pid)" = "$old" ]
[ "$(jsonfilter -i "$data" -e '@.selected_server')" = active ]
echo 'VM Real Delay with DNS hostname passed'
stage=crash
old=$(pid)
kill -KILL "$old"
for n in $(seq 1 8); do
	[ "$($net status || true)" != inactive ] || break
	sleep 1
done
[ "$($net status)" = inactive ]
[ "$($net guard)" = armed ]
if lan ping -c1 -W1 1.1.1.1 >/dev/null; then exit 1; fi
nft list table inet vasle_guard | grep -Eq 'counter packets [1-9][0-9]* bytes .* drop'
if lan nslookup -type=A -timeout=1 -retry=1 local.test 192.168.10.1 >/dev/null 2>&1; then exit 1; fi
management
echo 'VM kill switch and strict DNS blocked fallback'
stage=respawn
for n in $(seq 1 35); do
	[ "$($net status || true)" != active ] || break
	sleep 1
done
check_active
[ "$(pid)" != "$old" ]
query 192.168.10.1 192.0.2.44
echo 'VM procd crash recovery passed'
stage=reload
fw4 reload >/dev/null 2>&1
check_active
query 192.168.10.1 192.0.2.44
echo 'VM firewall reload passed'
stage=routing-repair
old=$(pid)
"$net" stop
[ "$($net guard)" = armed ]
three_failures
grep -q 'Routing restarted. Tunnel verified' "$health"
[ "$(pid)" = "$old" ]
check_active
echo 'VM monitor restored routing without replacing Xray'
stage=restart
rpc serviceAction '{"action":"restart"}'
check_active
[ "$(pid)" != "$old" ]
echo 'VM manual restart passed'
stage=disconnect
rpc serviceAction '{"action":"stop"}'
[ ! -e /var/run/vasle/xray.ready ]
[ "$($net guard)" = inactive ]
[ "$($net status)" = inactive ]
lan ping -c1 -W2 1.1.1.1 >/dev/null
query 192.168.10.1 192.0.2.33
echo 'VM explicit release passed'
stage=normal
uci set vasle.main.strict_dns=0
uci set vasle.main.fallback=backup
uci commit vasle
rpc serviceAction '{"action":"start"}'
check_active
query 192.168.10.1 192.0.2.44
query fd00::1 192.0.2.44
tunnel
echo 'VM normal DNS passed'
stage=fallback
rpc selectServer '{"id":"bad"}'
three_failures
grep -q 'Fallback verified' "$health"
[ "$(jsonfilter -i "$data" -e '@.selected_server')" = backup ]
check_active
echo 'VM monitored fallback passed'
stage=monitor-restart
# No alternative remains once the configured backup is selected. Interrupt
# both health endpoints without killing Xray, then verify cooldown.
old=$(pid)
nft add table inet outage
nft 'add chain inet outage output { type filter hook output priority filter; policy accept; }'
nft 'add rule inet outage output tcp dport 19100 reject'
sed -i 's/"retry": *[0-9]*/"retry": 0/' "$health"
three_failures
grep -q 'Xray restarted. Tunnel probe failed' "$health"
[ "$(pid)" != "$old" ]
old=$(pid)
three_failures
[ "$(pid)" = "$old" ]
nft delete table inet outage
sed -i 's/"checked": *[0-9]*/"checked": 0/' "$health"
rpc healthCheck
grep -q 'Healthy' "$health"
check_active
echo 'VM monitored restart, cooldown and outage recovery passed'
stage=stop
rpc serviceAction '{"action":"stop"}'
[ "$($net guard)" = inactive ]
[ "$($net status)" = inactive ]
rpc setProtection '{"monitor":false,"strict_dns":false,"kill_switch":false,"fallback":""}'
if grep -q 'vasle tunnel health' /etc/crontabs/root; then exit 1; fi
echo 'VM monitor schedule removal passed'
trap - EXIT
echo VM_PASS
