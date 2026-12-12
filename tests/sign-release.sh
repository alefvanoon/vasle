#!/bin/sh
# Offline signing test using throwaway keys, a real Vasle APK and fixture IPKs.
set -eu
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export XDG_CONFIG_HOME="$work/config"
sh tools/release-keys.sh generate >/dev/null
dir="$XDG_CONFIG_HOME/vasle/release"
mkdir "$work/input" "$work/control"
version=$(cat VERSION)
revision=$(sed -n 's/^PKG_RELEASE:=//p' package/luci-app-vasle/Makefile)
cp "$1" "$work/input/luci-app-vasle_${version}-openwrt-25.12.6_all.apk"
printf 'Package: luci-app-vasle\nArchitecture: all\nVersion: %s-r%s\n' "$version" "$revision" >"$work/control/control"
tar -czf "$work/control.tar.gz" -C "$work/control" ./control
for r in 24.10.8 23.05.6; do
	tar -czf "$work/input/luci-app-vasle_${version}-openwrt-${r}_all.ipk" -C "$work" ./control.tar.gz
done
VASLE_USIGN_PRIVATE_KEY=$(cat "$dir/usign.key") \
VASLE_APK_PRIVATE_KEY=$(cat "$dir/apk.key") \
VASLE_USIGN_PUBLIC_KEY=$(cat "$dir/vasle-usign.pub") \
sh tools/sign-release.sh "$work/input" "$work/assets"
cd "$work/assets"
cmp vasle-apk.pem "$dir/vasle-apk.pem"
for f in vasle-manifest-*.txt; do
	usign -V -p "$dir/vasle-usign.pub" -m "$f" -q
	echo 'tampered' >>"$f"
	if usign -V -p "$dir/vasle-usign.pub" -m "$f" -q; then exit 1; fi
done
if grep -qFf "$dir/apk.key" ./*.txt; then exit 1; fi
echo 'Signing and tamper tests passed'
