#!/bin/sh
# Build the test disk from an explicit file list. No NICs or host shares.
set -eu
image=${1:?Pass the compressed OpenWrt 25.12.6 generic ext4 x86-64 image}
packages=$(realpath "${2:?Pass the directory of signed offline APK repositories}")
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
hash=f8538784d0288b4133a99ac2a68443e4922ffde6343e80df56a5882364b9d499
printf '%s  %s\n' "$hash" "$image" | sha256sum -c -
gzip -dc "$image" > "$work/router.img"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -keyout "$work/key" -out "$work/cert" \
	-subj /CN=connectivitycheck.gstatic.com -addext subjectAltName=DNS:connectivitycheck.gstatic.com 2>/dev/null
tar -cf "$work/source.tar" tests/fixtures/openwrt-real-delay.sh \
	root/etc/init.d/vasle-xray root/etc/config/vasle root/usr/share/rpcd/ucode/luci.vasle.uc \
	root/usr/libexec/vasle/network root/usr/libexec/vasle/xray-run root/usr/libexec/vasle/real-delay \
	-C "$work" cert key
(
	cd "$packages"
	tar -rf "$work/source.tar" base/packages.adb packages/packages.adb kmods/packages.adb \
		base/ip-full-*.apk base/libbpf1-*.apk base/libelf1-*.apk \
		packages/coreutils-*.apk packages/curl-*.apk packages/libcurl4-*.apk \
		packages/libnghttp2-14-*.apk packages/xray-core-*.apk \
		kmods/kmod-nf-tproxy-*.apk kmods/kmod-nft-tproxy-*.apk
)
if [ "${3:-}" = network ]; then
	tar -rf "$work/source.tar" tests/fixtures/openwrt-network.sh root/etc/init.d/vasle root/usr/libexec/vasle/reconcile-cron
	(cd "$packages" && tar -rf "$work/source.tar" kmods/kmod-veth-*.apk packages/v2ray-geoip-*.apk)
fi
(
	while :; do
		sleep 3
		printf '\r'
		sleep 1
		grep -q 'root@.*#' "$work/console" || continue
		printf 'cd /tmp && tar -xf /dev/vdb && sh tests/fixtures/openwrt-real-delay.sh; poweroff\r'
		break
	done
) | timeout 520 qemu-system-x86_64 -accel tcg -m 512 -nic none \
	-display none -monitor none -serial stdio -no-reboot \
	-drive "file=$work/router.img,format=raw,if=virtio" \
	-drive "file=$work/source.tar,format=raw,if=virtio,readonly=on" \
	>"$work/console" 2>&1 || { tail -35 "$work/console"; exit 1; }
grep -q '^VM_PASS' "$work/console" || { tail -35 "$work/console"; exit 1; }
grep -E '^(VM|candidate |active |bad |[[:space:]]*"(latency|availability)")' "$work/console"
