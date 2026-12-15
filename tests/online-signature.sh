#!/bin/sh
# Exercise the packaged download and verification path with a disposable key.
set -eu
umask 077
installer="$PWD/install.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
mkdir assets
usign -G -s secret -p assets/vasle-usign.pub
pin=$(sha256sum assets/vasle-usign.pub | cut -d' ' -f1)
# Stop before parsing package metadata or executing any package commands.
sed -n '/^fetch_asset() {/,/^manifest_value() {/p' "$installer" |
    sed -e '$d' -e "s/c1a3c49a6c9589aa1c7a3e57c780e1cdee902318cd0e10eb9b922f92b93538fa/$pin/" -e 's|/tmp/vasle-install|./vasle-install|' >verify
fail() { echo "$*" >&2; exit 1; }
curl() {
    while [ "$1" != --output ]; do shift; done
    case "$3" in https://example.invalid/v1.0.0/*) ;; *) return 1;; esac
    cp "assets/${3##*/}" "$2"
}
export ONLINE=1
export STAGED=update
export VASLE_USIGN_PUBLIC_KEY=
for PKG_MANAGER in apk opkg; do
    name="vasle-manifest-$PKG_MANAGER-25.12.6.txt"
    export MANIFEST_URL="https://example.invalid/v1.0.0/$name"
    echo version=1.0.0 >"assets/$name"
    usign -S -s secret -m "assets/$name" -x "assets/$name.sig"
    ( . ./verify )
    echo version=1.0.1 >"assets/$name"
    if ( . ./verify ) 2>error; then exit 1; fi
    grep -q 'signature verification failed' error
done
