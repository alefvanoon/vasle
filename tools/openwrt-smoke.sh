#!/bin/sh
# Boot a disposable, offline OpenWrt VM. No host paths are shared with it.
set -eu
image=${1:?Pass the compressed OpenWrt 25.12.6 generic ext4 x86-64 image}
packages=${2:?Pass the directory containing packages.adb and coreutils and Xray APKs}
packages=$(realpath "$packages")
hash=f8538784d0288b4133a99ac2a68443e4922ffde6343e80df56a5882364b9d499
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$image" "$work/image.gz"
printf '%s  %s\n' "$hash" "$work/image.gz" | sha256sum -c -
gzip -dc "$work/image.gz" > "$work/router.img"
# Expand the package hooks on the host. Execute them only inside the guest.
sed -n '/^define Package\/luci-app-vasle\/\(postinst\|prerm\)$/,/^endef$/p' package/luci-app-vasle/Makefile > "$work/Makefile"
cat >> "$work/Makefile" <<'MAKE'
$(file >postinst,$(Package/luci-app-vasle/postinst))
$(file >prerm,$(Package/luci-app-vasle/prerm))
all: ;
MAKE
make -C "$work"
tar -cf "$work/source.tar" tests/fixtures/openwrt-service.sh tests/health-runtime.sh tests/operation-runtime.sh root/etc/init.d/vasle \
	root/usr/share/rpcd/ucode/luci.vasle.uc root/etc/init.d/vasle-xray root/etc/config/vasle root/usr/libexec/vasle/network \
	-C "$work" postinst prerm \
	-C "$packages" coreutils-9.9-r2.apk coreutils-stat-9.9-r2.apk packages.adb xray-core-26.11.9-r2.apk

if [ -n "${3:-}" ]; then
	sh tools/fixture-apk.sh "$work" "$(realpath "$3")"
fi

# Reuse only this temporary disk between boots to check persistent UCI state.
for phase in prepare verify; do
	(
		while :; do
			sleep 3
			printf '\r'
			sleep 1
			grep -q "root@.*#" "$work/console" || continue
			printf 'cd /tmp && tar -xf /dev/vdb && sh tests/fixtures/openwrt-service.sh %s; poweroff\r' "$phase"
			break
		done
	) | timeout 240 qemu-system-x86_64 -accel tcg -m 256 -nic none \
		-display none -monitor none -serial stdio -no-reboot \
		-drive "file=$work/router.img,format=raw,if=virtio" \
		-drive "file=$work/source.tar,format=raw,if=virtio,readonly=on" \
		> "$work/console" 2>&1 || { tail -75 "$work/console"; exit 1; }
	grep -q "VASLE_PASS_$phase" "$work/console" || { tail -75 "$work/console"; exit 1; }
	echo "OpenWrt $phase passed"
done
