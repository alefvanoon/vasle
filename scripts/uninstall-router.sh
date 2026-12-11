#!/bin/sh
set -eu

ROUTER=${ROUTER:-192.168.1.1}
PURGE=${PURGE:-0}

ssh "root@$ROUTER" 'opkg remove luci-app-vpn-manager'
if [ "$PURGE" = 1 ]; then
	ssh "root@$ROUTER" 'rm -rf /etc/vpn-manager; uci -q delete vpn_manager; uci commit vpn_manager'
fi
