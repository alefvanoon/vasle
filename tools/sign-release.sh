#!/bin/sh
# Input is the merged SDK artifacts. Only the fresh output directory is published.
set -eu
umask 077
input=$(realpath "$1")
mkdir "$2"
out=$(realpath "$2")
keys=$(mktemp -d)
trap 'rm -rf "$keys"' EXIT
trap 'exit 1' HUP INT TERM
printf '%s\n' "${VASLE_USIGN_PRIVATE_KEY:?Missing usign key}" >"$keys/usign.key"
printf '%s\n' "${VASLE_APK_PRIVATE_KEY:?Missing APK key}" >"$keys/apk.key"
unset VASLE_USIGN_PRIVATE_KEY VASLE_APK_PRIVATE_KEY
printf '%s\n' "${VASLE_USIGN_PUBLIC_KEY:?Missing usign public key}" >"$out/vasle-usign.pub"
mkdir "$keys/trusted"
openssl pkey -in "$keys/apk.key" -pubout -out "$keys/trusted/vasle-apk.pem"
cp "$keys/trusted/vasle-apk.pem" "$out/"
cp install.sh "$out/"
version=$(cat VERSION)
revision=$(sed -n 's/^PKG_RELEASE:=//p' package/luci-app-vasle/Makefile)
profiles=package/release-targets.txt
count=0
while read -r release manager rest || [ -n "$release" ]; do
	case "$release" in ''|'#'*) continue ;; *[!0-9.]*) exit 1 ;; esac
	case "$manager" in apk) ext=apk ;; opkg) ext=ipk ;; *) exit 1 ;; esac
	asset="luci-app-vasle_${version}-openwrt-${release}_all.$ext"
	src="$input/$asset"
	test -f "$src" && test ! -L "$src" || exit 1
	cp "$src" "$keys/$asset"
	pkg="$keys/$asset"
	if [ "$manager" = apk ]; then
		# Only the offline input has an ephemeral SDK signature. Require
		# strict verification with the publisher key before generating assets.
		apk adbsign --allow-untrusted --reset-signatures --sign-key "$keys/apk.key" "$pkg"
		apk verify --keys-dir "$keys/trusted" "$pkg"
		apk adbdump "$pkg" >"$keys/info"
		grep -Fxq '  name: luci-app-vasle' "$keys/info"
		grep -Fxq "  version: $version-r$revision" "$keys/info"
		grep -Fxq '  arch: noarch' "$keys/info"
	else
		tar -xOzf "$pkg" ./control.tar.gz >"$keys/control.tar.gz"
		tar -xOzf "$keys/control.tar.gz" ./control >"$keys/info"
		grep -Fxq 'Package: luci-app-vasle' "$keys/info"
		grep -Fxq 'Architecture: all' "$keys/info"
		grep -Fxq "Version: $version-$revision" "$keys/info" ||
			grep -Fxq "Version: $version-r$revision" "$keys/info"
	fi
	sh tools/release-assets.sh "$release" "$pkg" "$out" "$profiles"
	manifest="$out/vasle-manifest-$manager-$release.txt"
	usign -S -m "$manifest" -s "$keys/usign.key" -x "$manifest.sig"
	usign -V -m "$manifest" -p "$out/vasle-usign.pub" -x "$manifest.sig"
	count=$((count + 1))
done <"$profiles"
test "$count" -gt 0
cd "$out"
sha256sum -c ./*.sha256
sha256sum ./* >"$keys/sums"
mv "$keys/sums" SHA256SUMS
usign -S -m SHA256SUMS -s "$keys/usign.key"
usign -V -m SHA256SUMS -p vasle-usign.pub
sha256sum -c SHA256SUMS
