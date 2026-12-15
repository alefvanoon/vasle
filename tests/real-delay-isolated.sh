#!/bin/sh
# Linux host only. Use a disposable network and subordinate group IDs.
set -eu
if [ "${1:-}" != isolated ]; then
	exec unshare -rn --map-auto sh "$0" isolated
fi
[ "$(ip -o link show | cut -d: -f2)" = ' lo' ] && [ "$(id -u)" = 0 ] || exit 1
[ -z "$(nft list tables)" ] || exit 1
ip link set lo up
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
printf 'vasle-xray:x:1234:\n' > "$work/group"
ln -s "${BUSYBOX:-$(command -v busybox)}" "$work/busybox"
sed -e "s|/bin/busybox|$work/busybox|" -e "s|/etc/group|$work/group|" \
	root/usr/libexec/vasle/real-delay > "$work/probe"
python3 tests/fixtures/real-delay.py "$work/probe"
