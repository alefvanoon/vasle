#!/bin/sh
set -eu

ROUTER=${ROUTER:-192.168.1.1}
PACKAGE=${1:-"$(dirname "$0")/../dist/luci-app-vpn-manager_0.1.25_all.ipk"}
REMOTE=/tmp/luci-app-vpn-manager.ipk

[ -f "$PACKAGE" ] || { echo "Package not found: $PACKAGE" >&2; exit 1; }
scp -O "$PACKAGE" "root@$ROUTER:$REMOTE"
ssh "root@$ROUTER" "opkg install '$REMOTE' && rm -f '$REMOTE'"
