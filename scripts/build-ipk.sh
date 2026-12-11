#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
VERSION=${VERSION:-0.1.25}
OUTPUT=${OUTPUT:-"$ROOT/dist/luci-app-vpn-manager_${VERSION}_all.ipk"}
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT HUP INT TERM

mkdir -p "$STAGE/control" "$STAGE/data"
cp -R "$ROOT/root/." "$STAGE/data/"
mkdir -p "$STAGE/data/www/luci-static"
cp -R "$ROOT/htdocs/luci-static/." "$STAGE/data/www/luci-static/"
cp "$STAGE/data/www/luci-static/resources/view/vpn-manager.js" "$STAGE/data/www/luci-static/resources/view/vpn-manager-r21.js"
cp "$STAGE/data/www/luci-static/resources/view/vpn-manager.css" "$STAGE/data/www/luci-static/resources/view/vpn-manager-r21.css"
chmod 755 "$STAGE/data/usr/libexec/vpn-manager/reconcile-cron"

CONFIG_MD5=$(md5sum "$ROOT/root/etc/config/vpn_manager" | cut -d ' ' -f 1)
DATA_MD5=$(md5sum "$ROOT/root/etc/vpn-manager/data.json" | cut -d ' ' -f 1)

cat >"$STAGE/control/control" <<EOF
Package: luci-app-vpn-manager
Version: $VERSION
Depends: luci-base, rpcd-mod-luci, firewall4, openwrt-xray, curl
Architecture: all
Maintainer: VPN Manager
Description: Lightweight LuCI manager for Xray and optional Firefox VPN
Conffiles:
 /etc/config/vpn_manager $CONFIG_MD5
 /etc/vpn-manager/data.json $DATA_MD5
EOF

cat >"$STAGE/control/postinst" <<'EOF'
#!/bin/sh
[ -n "$IPKG_INSTROOT" ] && exit 0
[ -f /etc/vpn-manager/data.json ] && chmod 600 /etc/vpn-manager/data.json
rm -f /tmp/luci-indexcache.*
rm -rf /tmp/luci-modulecache
/usr/libexec/vpn-manager/reconcile-cron >/dev/null 2>&1 || true
/etc/init.d/rpcd reload >/dev/null 2>&1 || true
exit 0
EOF

cat >"$STAGE/control/postrm" <<'EOF'
#!/bin/sh
[ -n "$IPKG_INSTROOT" ] && exit 0
rm -f /tmp/luci-indexcache.*
rm -rf /tmp/luci-modulecache
[ "$1" = remove ] && {
	CRON=/etc/crontabs/root
	TMP=/etc/crontabs/.root.vpn-manager.$$
	[ -f "$CRON" ] && sed '/# vpn-manager subscription refresh$/d' "$CRON" >"$TMP" || : >"$TMP"
	if [ -f "$CRON" ] && ! cmp -s "$CRON" "$TMP"; then
		mv -f "$TMP" "$CRON"
		chmod 600 "$CRON"
		/etc/init.d/cron restart >/dev/null 2>&1 || true
	else
		rm -f "$TMP"
	fi
}
/etc/init.d/rpcd reload >/dev/null 2>&1 || true
exit 0
EOF

chmod 755 "$STAGE/control/postinst" "$STAGE/control/postrm"
mkdir -p "$(dirname -- "$OUTPUT")"
(
	cd "$STAGE/control"
	tar --sort=name --owner=0 --group=0 --numeric-owner -czf "$STAGE/control.tar.gz" .
)
(
	cd "$STAGE/data"
	tar --sort=name --owner=0 --group=0 --numeric-owner -czf "$STAGE/data.tar.gz" .
)
printf '2.0\n' >"$STAGE/debian-binary"
rm -f "$OUTPUT"
(
	cd "$STAGE"
	tar --format=gnu --numeric-owner --owner=0 --group=0 --mtime='@0' -cf - ./debian-binary ./data.tar.gz ./control.tar.gz | gzip -n - >"$OUTPUT"
)
printf '%s\n' "$OUTPUT"
