#!/bin/sh
# Run only through the offline QEMU harness, on a fresh disposable image.
set -eu
[ -b /dev/vdb ] && [ -f /tmp/tests/fixtures/openwrt-real-delay.sh ] || exit 1
[ "$(ls /sys/class/net)" = lo ] || exit 1
ubus -t 90 wait_for service
ubus -t 90 wait_for network.interface
sleep 5
echo "VM starting dependencies"
apk --no-progress --no-network --repositories-file /dev/null -X /tmp/base/packages.adb -X /tmp/packages/packages.adb -X /tmp/kmods/packages.adb add coreutils-stat xray-core curl ip-full kmod-nft-tproxy
/etc/init.d/xray stop || true
cp -r root/* /
mkdir -p /etc/vasle
chmod 700 /etc/vasle
echo 'vasle-xray:x:1234:' >>/etc/group
/etc/init.d/rpcd restart
mkdir /tmp/www
cat > /tmp/www/generate_204 <<'CGI'
#!/bin/sh
printf 'Status: 204 No Content\r\nContent-Type: text/plain\r\n\r\n'
CGI
chmod +x /tmp/www/generate_204
cat cert >> /etc/ssl/certs/ca-certificates.crt
ip addr add 192.0.2.1/32 dev lo
uhttpd -f -h /tmp/www -x /generate_204 -s 192.0.2.1:19443 -C /tmp/cert -K /tmp/key >/tmp/web.log 2>&1 &
candidate=$(cat /proc/sys/kernel/random/uuid)
good=$(cat /proc/sys/kernel/random/uuid)
bad=$(cat /proc/sys/kernel/random/uuid)
if [ -f tests/fixtures/openwrt-network.sh ]; then
	. tests/fixtures/openwrt-network.sh
	exit 0
fi
cat >/tmp/hop.json <<JSON
{"inbounds":[{"listen":"127.0.0.1","port":19100,"protocol":"vless","settings":{"clients":[{"id":"$good"},{"id":"$candidate"}],"decryption":"none"}}],"outbounds":[{"protocol":"freedom","settings":{"finalRules":[{"action":"allow","network":"tcp","ip":["192.0.2.1"]}],"redirect":"192.0.2.1:19443"}}]}
JSON
xray run -c /tmp/hop.json >/tmp/hop.log 2>&1 &
cat >/etc/vasle/data.json <<JSON
{"selected_server":"active","servers":[{"id":"active","name":"Active","address":"127.0.0.1","port":19100,"protocol":"vless","network":"tcp","security":"none","userId":"$good"},{"id":"candidate","name":"Candidate","address":"127.0.0.1","port":19100,"protocol":"vless","network":"tcp","security":"none","userId":"$candidate"},{"id":"bad","name":"Invalid","address":"127.0.0.1","port":19100,"protocol":"vless","network":"tcp","security":"none","userId":"$bad"}]}
JSON
cat >/etc/vasle/xray.json <<JSON
{"inbounds":[{"listen":"127.0.0.1","port":19091,"protocol":"dokodemo-door","settings":{"address":"connectivitycheck.gstatic.com","port":443,"network":"tcp"}},{"port":12345,"protocol":"dokodemo-door","settings":{"network":"tcp,udp","followRedirect":true},"streamSettings":{"sockopt":{"tproxy":"tproxy"}}}],"outbounds":[{"tag":"proxy","protocol":"vless","settings":{"vnext":[{"address":"127.0.0.1","port":19100,"users":[{"id":"$good","encryption":"none"}]}]}}]}
JSON
chmod 600 /etc/vasle/*.json
ip link show br-lan >/dev/null 2>&1 || ip link add br-lan type bridge
ip link set br-lan up
uci set vasle.main.enabled=1
uci set vasle.main.provider=xray
uci set vasle.main.proxy_router=1
uci set vasle.main.lan_interface=br-lan
uci commit vasle
echo "VM starting service"
/etc/init.d/vasle-xray start
for n in $(seq 1 30); do
	[ "$(/usr/libexec/vasle/network status)" != active ] || break
	sleep 1
done
[ "$(/usr/libexec/vasle/network status)" = active ] || {
	logread | grep 'vasle-network' | tail -5
	exit 1
}
echo 'VM router proxy active'
# Loopback traffic normally bypasses router interception. Enforce the group
# requirement on the local VLESS hop too, leaving Vasle's own rules untouched.
nft -f - <<'NFT'
table inet fixture {
	chain output {
		type filter hook output priority filter; policy accept;
		meta skgid 1234 return
		tcp dport 19100 reject
	}
}
NFT
if nc 127.0.0.1 19100 </dev/null >/dev/null 2>&1; then exit 1; fi
echo 'VM group check passed'
check(){
  curl -q --silent --show-error --max-time 6 --connect-to connectivitycheck.gstatic.com:443:127.0.0.1:19091 -o /dev/null -w '%{http_code}' https://connectivitycheck.gstatic.com/generate_204
}
pid=$(sed -n 's/^pid=//p' /var/run/vasle/xray.ready)
[ "$(check)" = 204 ]
for id in candidate bad active candidate; do
  reply=$(ubus -t 20 call luci.vasle testLatency "{\"id\":\"$id\"}")
  echo "$id $reply"
  state=$(jsonfilter -s "$reply" -e '@.availability')
  if [ "$id" = bad ]; then [ "$state" = unavailable ]; else [ "$state" = available ]; fi
  [ "$(jsonfilter -i /etc/vasle/data.json -e '@.selected_server')" = active ]
  [ "$pid" = "$(sed -n 's/^pid=//p' /var/run/vasle/xray.ready)" ]
  kill -0 "$pid"
  [ "$(check)" = 204 ]
  [ "$(/usr/libexec/vasle/network status)" = active ]
done
[ -z "$(ls -A /tmp/vasle-tmp)" ]
if netstat -lnt | grep -q ':19096 '; then exit 1; fi
echo VM_PASS
