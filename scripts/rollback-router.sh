#!/bin/sh
set -eu

ROUTER=${ROUTER:-192.168.1.1}
ARCHIVE=${1:-"$(dirname "$0")/../backups/router-prechange-20261210.tar.gz"}
[ -f "$ARCHIVE" ] || { echo "Backup archive not found: $ARCHIVE" >&2; exit 1; }

ssh "root@$ROUTER" 'mkdir -p /tmp/vpn-manager-rollback'
scp -O "$ARCHIVE" "root@$ROUTER:/tmp/vpn-manager-rollback/router.tar.gz"
ssh "root@$ROUTER" 'tar -xzf /tmp/vpn-manager-rollback/router.tar.gz -C / && /usr/bin/xray run -test -c /etc/xray/config.json'
echo 'Files restored and Xray config validated. Review service state before restarting anything.'
