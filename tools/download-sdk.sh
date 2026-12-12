#!/bin/sh
# Fetch a pinned OpenWrt SDK. Never expose a partial download as the result.
set -eu
release=$1
archive=$2
digest=$3
output=$4
temp=$(mktemp "$output.part.XXXXXX")
trap 'rm -f "$temp"' EXIT
trap 'exit 1' HUP INT TERM

for host in downloads.openwrt.org archive.openwrt.org mirror-03.infra.openwrt.org; do
	echo "Downloading OpenWrt $release SDK from $host"
	if curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
		--connect-timeout 15 --max-time 300 --retry 1 --retry-delay 2 \
		--output "$temp" "https://$host/releases/$release/targets/x86/64/$archive"; then
		if printf '%s  %s\n' "$digest" "$temp" | sha256sum --check --status; then
			mv -f "$temp" "$output"
			exit 0
		fi
		echo "Rejected SDK from $host due to a SHA-256 mismatch" >&2
	fi
done
echo "No verified SDK available for OpenWrt $release" >&2
exit 1
