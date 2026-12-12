#!/bin/sh
# Only run inside the network-isolated QEMU fixture.
set -eu
[ -b /dev/vdb ] && [ -f /tmp/tests/fixtures/openwrt-service.sh ] || exit 1
ubus -t 25 wait_for service
case "$1" in
	prepare)
		apk --no-network --repositories-file /dev/null -X /tmp/packages.adb add coreutils-stat xray-core
		if [ -f /tmp/fixture1.apk ]; then
			local_apk() {
				apk --no-network --repositories-file /dev/null --keys-dir /tmp/keys "$@"
			}
			local_apk add /tmp/fixture1.apk
			test -x /usr/libexec/vasle/network
			archive=$(/usr/bin/vasle backup)
			/usr/bin/vasle check-backup "$archive"
			uci set vasle.main.refresh_hours=17
			uci commit vasle
			mv /usr/libexec/vasle/reconcile-cron /tmp/reconcile-original
			printf '#!/bin/sh\nif [ ! -f /tmp/failed-once ]; then touch /tmp/failed-once; exit 1; fi\nexit 0\n' >/usr/libexec/vasle/reconcile-cron
			chmod 755 /usr/libexec/vasle/reconcile-cron
			if vasle restore "$archive"; then exit 1; fi
			[ -f /tmp/failed-once ] && [ "$(uci get vasle.main.refresh_hours)" = 17 ] || exit 1
			mv /tmp/reconcile-original /usr/libexec/vasle/reconcile-cron
			vasle restore "$archive"
			[ "$(uci get vasle.main.refresh_hours)" = 6 ]
			uci set vasle.main.refresh_hours=17
			uci commit vasle
			printf 'changed' >> "$archive"
			if vasle restore "$archive"; then exit 1; fi
			[ "$(uci get vasle.main.refresh_hours)" = 17 ]
			echo 'invalid' >/etc/vasle/xray.json
			bad=$(vasle backup)
			rm /etc/vasle/xray.json
			if vasle restore "$bad"; then exit 1; fi
			[ ! -e /etc/vasle/xray.json ]
			[ "$(uci get vasle.main.refresh_hours)" = 17 ]
			umask 077
			stage_fixture() {
				dir=/root/vasle-releases/$1
				mkdir -p "$dir"
				ver=$(cat "/tmp/version$2")
				pkg="luci-app-vasle_${ver}-openwrt-25.12.6_all.apk"
				cp "/tmp/fixture$2.apk" "$dir/$pkg"
				cp /tmp/keys/fixture.pem "$dir/vasle-apk.pem"
				printf '%s\n' "version=$ver" openwrt_release=25.12.6 package_manager=apk "package=$pkg" \
					"sha256=$(sha256sum "$dir/$pkg" | cut -d ' ' -f1)" min_free_kb=1 min_mem_kb=1 >"$dir/vasle-manifest-apk-25.12.6.txt"
				chmod 600 "$dir"/*
			}
			stage_fixture update 2
			echo invalid >> "$dir/vasle-apk.pem"
			if vasle update; then exit 1; fi
			local_apk list --installed luci-app-vasle | grep -q -- '-r1 '
			stage_fixture update 2
			vasle update
			local_apk list --installed luci-app-vasle | grep -q -- '-r2 '
			stage_fixture rollback 1
			# Exercise the packaged RPC handler with only the service-state
			# dependencies stubbed. The CLI repeats all guards on the guest.
			plugin=/usr/share/rpcd/ucode/luci.vasle.uc
			{
				echo "import { open, readfile, lstat, mkdir, unlink } from 'fs';"
				echo "const PRIVATE_TMP_DIR = '/tmp/vasle-tmp'; let tempCounter = 0;"
				echo "function settings() { return {provider:'direct',enabled:false}; }"
				echo "function managedXrayRunning() { return false; }"
				echo "function transparentState() { return {state:'inactive'}; }"
				sed -n '/^function shellquote(/,/^}/p; /^function privateTempDirectoryReady(/,/^function saveJson(/ { /^function saveJson(/!p; }; /^function packageChange(/,/^}/p' "$plugin"
				echo "assert(packageChange({args:{action:'unrecognized'}}).error);"
				echo "assert(packageChange({args:{action:'rollback'}}).result);"
			} | ucode -
			count=0
			while [ "$(cat /tmp/vasle-tmp/package-state)" = running ]; do
				count=$((count+1))
				[ "$count" -lt 60 ] || exit 1
				sleep 1
			done
			[ "$(cat /tmp/vasle-tmp/package-state)" = complete ]
			local_apk list --installed luci-app-vasle | grep -q -- '-r1 '
			umask 022
			[ "$(uci get vasle.main.refresh_hours)" = 17 ]
			/etc/init.d/vasle-xray enable
			local_apk del luci-app-vasle >/tmp/removal.log 2>&1 || { cat /tmp/removal.log; exit 1; }
			if grep -q 'ERROR:' /tmp/removal.log; then cat /tmp/removal.log; exit 1; fi
			[ ! -L /etc/rc.d/S95vasle-xray ]
			[ ! -e /usr/libexec/vasle/network ]
			echo "Signed fixture lifecycle passed"
		fi
		mkdir -p /usr/libexec/vasle
		cp root/etc/config/vasle /etc/config/
		cp root/etc/init.d/vasle-xray /etc/init.d/
		cp root/etc/init.d/vasle /etc/init.d/
		cp root/usr/libexec/vasle/network /usr/libexec/vasle/
		sh tests/health-runtime.sh
		sh tests/operation-runtime.sh
		/etc/init.d/vasle enable
		/etc/init.d/vasle-xray enable
		sh /tmp/postinst configure
		if /etc/init.d/vasle enabled || /etc/init.d/vasle-xray enabled; then exit 1; fi
		# Exercise the exact LAN guard generator against the guest nft kernel.
		sed '/^case "${1:-}" in$/,$d' /usr/libexec/vasle/network >/tmp/network-functions
		(
			. /tmp/network-functions
			safe_dir "$RUN_DIR"
			LAN_IF=br-lan
			KILL_SWITCH=1
			STRICT_DNS=1
			arm_guard
			arm_guard
			nft list table inet vasle_guard | grep -q 'chain local_dns'
			stop_owned
			guard_state
			[ "$GUARD_STATE" = armed ]
			release_guard
		)
		# Route the generated probe through a loopback-only SOCKS hop.
		# The default outbound is a blackhole, so bypassing the probe rule fails.
		ip link set lo up
		ip addr show dev lo | grep -q 'inet 127.0.0.1/' || ip addr add 127.0.0.1/8 dev lo
		ip addr show dev lo
		mkdir -p /tmp/health-www
		echo healthy >/tmp/health-www/check
		uhttpd -f -p 127.0.0.1:19093 -h /tmp/health-www &
		web=$!
		{
			echo 'function settings() { return {monitor:true, strict_dns:true, tunnel_stats:true}; }'
			sed -n '/^function protectionRules(/,/^function applyXrayOptions(/ { /^function applyXrayOptions(/!p; }' root/usr/share/rpcd/ucode/luci.vasle.uc
			cat <<'UCODE'
let candidate = {
	inbounds: [{tag:'test-hop', listen:'127.0.0.1', port:19092, protocol:'socks', settings:{auth:'noauth'}}],
	outbounds: [
		{tag:'block', protocol:'blackhole'},
		{tag:'proxy', protocol:'socks', settings:{servers:[{address:'127.0.0.1',port:19092}]}},
		{tag:'direct', protocol:'freedom'}
	],
	routing: { rules: [{type:'field', inboundTag:['test-hop'], outboundTag:'direct'}] }
};
applyProtection(candidate);
assert(candidate.inbounds[1].settings.address == 'connectivitycheck.gstatic.com');
candidate.inbounds[1].settings.address = '127.0.0.1';
candidate.inbounds[1].settings.port = 19093;
assert(candidate.inbounds[2].settings.address == 'cp.cloudflare.com');
candidate.inbounds[2].settings.address = '127.0.0.1';
candidate.inbounds[2].settings.port = 19093;
print(sprintf('%J', candidate));
UCODE
		} | ucode - >/tmp/probe.json
		xray run -test -c /tmp/probe.json
		xray run -c /tmp/probe.json &
		probe=$!
		count=0
		sleep 2
		netstat -lnt
		while ! (printf 'GET /check HTTP/1.0\r\nHost: localhost\r\n\r\n' | nc 127.0.0.1 19091 > /tmp/health-result && grep -q healthy /tmp/health-result); do
			count=$((count+1))
			[ "$count" -lt 5 ] || { cat /tmp/health-result; exit 1; }
			sleep 1
		done
		grep -qx healthy /tmp/health-result
		printf 'GET /check HTTP/1.0\r\nHost: localhost\r\n\r\n' | nc 127.0.0.1 19094 | grep -qx healthy
		xray api statsquery --server=127.0.0.1:19095 -timeout 2 -pattern 'outbound>>>proxy>>>traffic>>>' >/tmp/counters.json
		{
			echo "import { readfile } from 'fs';"
			sed -n '/^function tunnelCounters(/,/^}/p' root/usr/share/rpcd/ucode/luci.vasle.uc
			echo "let counts = tunnelCounters(readfile('/tmp/counters.json')); assert(counts.upload > 0 && counts.download > 0);"
		} | ucode - || { cat /tmp/counters.json; exit 1; }
		kill "$probe" "$web"
		echo "Xray loopback probe passed"
		uci set vasle.main.enabled=1
		uci set vasle.main.autoconnect=1
		uci commit vasle
		/etc/init.d/vasle enable
		/etc/init.d/vasle-xray enable
		sh /tmp/prerm upgrade
		sh /tmp/postinst configure
		/etc/init.d/vasle enabled
		/etc/init.d/vasle-xray enabled
		/etc/init.d/vasle-xray shutdown
		[ "$(uci get vasle.main.enabled)" = 1 ]
		;;
	verify)
		/etc/init.d/vasle enabled
		[ "$(uci get vasle.main.enabled)" = 1 ]
		[ "$(uci get vasle.main.autoconnect)" = 1 ]
		/etc/init.d/vasle-xray enabled
		# No managed runner or selected profile is installed. Restart must fail safely.
		if /etc/init.d/vasle-xray restart; then exit 1; fi
		[ "$(uci get vasle.main.enabled)" = 1 ]
		/etc/init.d/vasle-xray stop
		[ "$(uci get vasle.main.enabled)" = 0 ]
		;;
	*) exit 1 ;;
esac
sync
echo "VASLE_PASS_$1"
