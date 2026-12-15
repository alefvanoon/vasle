#!/bin/sh
# Standalone Vasle installer for OpenWrt.
# Release assets use a per-release manifest. See docs/installation.md for the format.

set -eu
umask 077

VERSION=${VERSION:-latest}
VASLE_REPOSITORY=${VASLE_REPOSITORY:-alefvanoon/vasle}
VASLE_RELEASE_BASE_URL=${VASLE_RELEASE_BASE_URL:-}
VASLE_USIGN_PUBLIC_KEY=${VASLE_USIGN_PUBLIC_KEY:-}
REPAIR=0
STAGED=
ONLINE=0
TMP_DIR=
BACKUP_DIR=
INSTALL_TRANSACTION=0

say() { printf '%s\n' "Vasle: $*"; }
fail() { say "ERROR: $*" >&2; exit 1; }

usage() {
	cat <<'EOF'
Install Vasle on a supported OpenWrt router.

Usage:
  sh install.sh [--version VERSION] [--repair]

Options:
  --version VERSION  Install an exact release (default: latest stable).
  --repair           Ask the package manager to reinstall the selected package.
  --help             Show this help.

Environment:
  VERSION                    Exact version; same as --version.
  VASLE_REPOSITORY           GitHub owner/repository (default: alefvanoon/vasle).
  VASLE_RELEASE_BASE_URL     HTTPS release base URL; overrides the repository URL.
  VASLE_USIGN_PUBLIC_KEY     Optional local copy of the pinned opkg public key.

The installer preserves existing settings and does not enable traffic interception.
It requires a published, version-specific signed release. SHA-256 checksums detect
damaged downloads but do not authenticate the publisher. apk verifies package trust
with a temporary keyring. opkg requires a detached usign signature on the manifest.
EOF
}

valid_version() {
	case "$1" in
		latest) return 0 ;;
		''|*[!A-Za-z0-9.+-]*|[!0-9]*) return 1 ;;
	esac
	return 0
}

cleanup() {
	if [ -n "$TMP_DIR" ]; then rm -rf "$TMP_DIR"; fi
	return 0
}
on_signal() {
	signal=$1
	trap - HUP INT TERM
	if [ "$INSTALL_TRANSACTION" = 1 ] && [ -n "$BACKUP_DIR" ] && [ -d "$BACKUP_DIR" ]; then
		say "interrupted by $signal during package installation; restoring saved Vasle and legacy settings"
		restore_existing_settings || say "WARNING: settings restore was incomplete; backup retained at $BACKUP_DIR"
		say "package-manager state may be partial; review its status before retrying"
	fi
	cleanup
	exit 1
}
trap cleanup 0
trap 'on_signal HUP' HUP
trap 'on_signal INT' INT
trap 'on_signal TERM' TERM

while [ "$#" -gt 0 ]; do
	case "$1" in
		--online-update)
			[ -z "$STAGED" ] || fail "conflicting package actions"
			STAGED=update
			ONLINE=1
			shift ;;
		--staged)
			[ -z "$STAGED" ] || fail "conflicting package actions"
			case "${2:-}" in update|rollback) STAGED=$2 ;; *) fail "expected update or rollback" ;; esac
			shift 2 ;;
		--version)
			[ "$#" -ge 2 ] || fail "--version requires a value"
			VERSION=$2
			shift 2
			;;
		--yes|-y) shift ;; # Compatibility with existing staged callers.
		--repair) REPAIR=1; shift ;;
		--help|-h) usage; exit 0 ;;
		*) fail "unknown option: $1 (use --help)" ;;
	esac
done

say "Checking system requirements"
valid_version "$VERSION" || fail "invalid version '$VERSION'"
[ "$(id -u)" = 0 ] || fail "run this installer as root"
[ -r /etc/openwrt_release ] || fail "this system does not identify itself as OpenWrt (/etc/openwrt_release missing)"

if [ -z "$STAGED" ] && [ -x /etc/init.d/vasle-xray ] && /etc/init.d/vasle-xray running; then
	fail "Vasle is running. Disconnect it in LuCI before installing."
fi

if [ -n "$STAGED" ]; then
	[ "$(uci -q get vasle.main.provider)" = direct ] && [ "$(uci -q get vasle.main.enabled)" = 0 ] || fail "disconnect Vasle first"
	[ "$(/usr/libexec/vasle/network status)" = inactive ] && [ "$(/usr/libexec/vasle/network guard)" = inactive ] || fail "network is not inactive"
	if /etc/init.d/vasle-xray running; then fail "stop managed Xray first"; fi
	if [ -e /tmp/vasle-tmp ] || [ -L /tmp/vasle-tmp ]; then
		[ ! -L /tmp/vasle-tmp ] && [ "$(stat -c '%u:%a' /tmp/vasle-tmp)" = 0:700 ] || fail "unsafe runtime directory"
	fi
	[ ! -L /tmp/vasle-tmp/refresh.json ] || fail "unsafe refresh state"
	if [ -f /tmp/vasle-tmp/refresh.json ]; then
		[ "$(jsonfilter -i /tmp/vasle-tmp/refresh.json -e '@.running')" = false ] || fail "finish subscription updates first"
	fi
	VASLE_USIGN_PUBLIC_KEY=
	VASLE_RELEASE_BASE_URL=
	if [ "$ONLINE" = 1 ]; then
		[ "$VERSION" != latest ] || fail "online updates require an exact version"
	else
		STAGE_DIR="/root/vasle-releases/$STAGED"
		for path in /root/vasle-releases "$STAGE_DIR"; do
			[ -d "$path" ] && [ ! -L "$path" ] && [ "$(stat -c '%u:%a' "$path")" = 0:700 ] || fail "expected private root-owned directory $path"
		done
	fi
fi
if { [ -z "$STAGED" ] || [ "$ONLINE" = 1 ]; } && [ -z "$VASLE_RELEASE_BASE_URL" ]; then
	case "$VASLE_REPOSITORY" in */*) ;; *) fail "VASLE_REPOSITORY must be owner/repository" ;; esac
	REPOSITORY_OWNER=${VASLE_REPOSITORY%%/*}
	REPOSITORY_NAME=${VASLE_REPOSITORY#*/}
	[ -n "$REPOSITORY_OWNER" ] && [ -n "$REPOSITORY_NAME" ] || fail "invalid VASLE_REPOSITORY"
	case "$REPOSITORY_OWNER$REPOSITORY_NAME" in *[!A-Za-z0-9_.-]*|*/*) fail "invalid VASLE_REPOSITORY" ;; esac
	VASLE_RELEASE_BASE_URL="https://github.com/$VASLE_REPOSITORY/releases"
fi
if [ -z "$STAGED" ] || [ "$ONLINE" = 1 ]; then
case "$VASLE_RELEASE_BASE_URL" in
	https://*) ;;
	*) fail "release base URL must use HTTPS" ;;
esac
case "$VASLE_RELEASE_BASE_URL" in *[!A-Za-z0-9._~:/-]*) fail "release base URL contains unsupported characters" ;; esac
fi

DIST_RELEASE=$(sed -n 's/^DISTRIB_RELEASE=[^A-Za-z0-9]*\([A-Za-z0-9.+_-]*\).*$/\1/p' /etc/openwrt_release | sed -n '1p')
DIST_TARGET=$(sed -n 's/^DISTRIB_TARGET=[^A-Za-z0-9]*\([A-Za-z0-9._/-]*\).*$/\1/p' /etc/openwrt_release | sed -n '1p')
[ -n "$DIST_RELEASE" ] || fail "could not read OpenWrt release from /etc/openwrt_release"
[ -n "$DIST_TARGET" ] || fail "could not read OpenWrt target from /etc/openwrt_release"

if command -v apk >/dev/null 2>&1; then
	PKG_MANAGER=apk
	PKG_ARCH=$(apk --print-arch 2>/dev/null | sed -n '1p' || true)
	if [ -z "$PKG_ARCH" ] && [ -r /etc/apk/arch ]; then
		PKG_ARCH=$(awk '$1 != "all" && $1 !~ /^#/ { arch=$1 } END { print arch }' /etc/apk/arch)
	fi
elif command -v opkg >/dev/null 2>&1; then
	PKG_MANAGER=opkg
	PKG_ARCH=$(opkg print-architecture 2>/dev/null | awk '$1 == "arch" && $2 != "all" && NF >= 3 { arch=$2 } END { print arch }')
else
	fail "no supported package manager found (expected apk or opkg)"
fi
[ -n "$PKG_ARCH" ] || fail "could not determine package architecture"

MANIFEST_NAME="vasle-manifest-${PKG_MANAGER}-${DIST_RELEASE}.txt"
if [ -n "$STAGED" ] && [ "$ONLINE" = 0 ]; then
	MANIFEST_URL="$STAGE_DIR/$MANIFEST_NAME"
elif [ "$VERSION" = latest ]; then
	MANIFEST_URL="$VASLE_RELEASE_BASE_URL/latest/download/$MANIFEST_NAME"
else
	MANIFEST_URL="$VASLE_RELEASE_BASE_URL/download/v$VERSION/$MANIFEST_NAME"
fi

CPU_ARCH=$(uname -m 2>/dev/null || echo unknown)
MEM_KB=$(awk '/^MemAvailable:/ { available=$2; seen=1 } /^MemFree:/ { free=$2 } END { if (seen) print available; else if (free) print free; else print 0 }' /proc/meminfo 2>/dev/null || echo 0)
if [ -d /overlay ]; then STORAGE_PATH=/overlay; else STORAGE_PATH=/; fi
FREE_KB=$(df -Pk "$STORAGE_PATH" 2>/dev/null | awk 'NR == 2 { print $4 }')
[ -n "$FREE_KB" ] || FREE_KB=0

say "OpenWrt $DIST_RELEASE, target $DIST_TARGET, CPU $CPU_ARCH, package architecture $PKG_ARCH ($PKG_MANAGER)"
say "Available memory: ${MEM_KB} KiB; writable storage: ${FREE_KB} KiB on $STORAGE_PATH"

if [ "$PKG_MANAGER" = apk ]; then
	if apk info -e luci-app-vasle >/dev/null 2>&1; then say "Existing Vasle package detected"; fi
	if apk info -e luci-app-vpn-manager >/dev/null 2>&1; then say "Legacy VPN Manager package detected; migration support depends on this release"; fi
else
	if opkg status luci-app-vasle 2>/dev/null | grep -q '^Status:.*installed'; then say "Existing Vasle package detected"; fi
	if opkg status luci-app-vpn-manager 2>/dev/null | grep -q '^Status:.*installed'; then say "Legacy VPN Manager package detected; migration support depends on this release"; fi
fi
XRAY_INSTALLED=0
if command -v apk >/dev/null 2>&1; then
	if apk info -e xray-core >/dev/null 2>&1; then XRAY_INSTALLED=1; fi
	if [ "$XRAY_INSTALLED" != 1 ] && [ -x /usr/bin/xray ]; then
		XRAY_OWNER=$(apk info -W /usr/bin/xray 2>/dev/null || true)
		case "$XRAY_OWNER" in *xray-core*) XRAY_INSTALLED=1 ;; esac
	fi
else
	if opkg status xray-core 2>/dev/null | grep -q '^Status:.*installed'; then XRAY_INSTALLED=1; fi
	if [ "$XRAY_INSTALLED" != 1 ] && [ -x /usr/bin/xray ]; then
		XRAY_OWNER=$(opkg search /usr/bin/xray 2>/dev/null || true)
		case "$XRAY_OWNER" in *xray-core*) XRAY_INSTALLED=1 ;; esac
	fi
fi
if [ -x /usr/bin/xray ] && [ "$XRAY_INSTALLED" != 1 ]; then
	fail "an unmanaged /usr/bin/xray exists; refusing to replace or conflict with it; install a package-managed xray-core or move it using the owning software's procedure"
fi
if [ "$XRAY_INSTALLED" = 1 ]; then
	say "Package-managed Xray Core detected; Vasle will use the dependency without replacing its binary"
else
	say "Xray Core will be installed from the router's configured, trusted package feed as a Vasle dependency"
fi
for service in transparent_proxy passwall passwall2 openclash homeproxy; do
	if [ -x "/etc/init.d/$service" ]; then
		say "Potential proxy service detected: $service (will not be modified)"
	fi
done
if [ -x /etc/init.d/xray ]; then
	say 'Existing /etc/init.d/xray service detected; Vasle will not stop or modify it. Check for duplicate Xray listeners or traffic interception before enabling Vasle.'
fi

say "Checking for a compatible Vasle release for OpenWrt $DIST_RELEASE ($PKG_MANAGER)"
fetch_asset() {
	url=$1
	dest=$2
	if [ "$ONLINE" = 1 ]; then
		curl -q -fsSL --max-redirs 5 --connect-timeout 10 --max-time 60 --max-filesize 4194304 --proto '=https' --proto-redir '=https' --output "$dest" "$url"
		return $?
	fi
	if [ -n "$STAGED" ]; then
		local_file="$STAGE_DIR/${url##*/}"
		[ -f "$local_file" ] && [ ! -L "$local_file" ] && [ "$(stat -c '%u:%a' "$local_file")" = 0:600 ] || return 1
		cp "$local_file" "$dest"
		return $?
	fi
	case "$url" in https://*) ;; *) fail "refusing non-HTTPS download URL" ;; esac
	if command -v uclient-fetch >/dev/null 2>&1; then
		uclient-fetch -q -T 30 -O "$dest" "$url"
	elif command -v curl >/dev/null 2>&1; then
		curl -q --fail --location --silent --show-error --connect-timeout 20 --max-time 180 --proto '=https' --proto-redir '=https' --tlsv1.2 --output "$dest" "$url"
	else
		fail "no known certificate-verifying TLS downloader found (expected uclient-fetch or curl)"
	fi
}

TMP_DIR=$(mktemp -d /tmp/vasle-install.XXXXXX) || fail "could not create a private temporary directory"
chmod 700 "$TMP_DIR" || fail "cannot secure temporary directory"
MANIFEST_FILE="$TMP_DIR/manifest.txt"
fetch_asset "$MANIFEST_URL" "$MANIFEST_FILE" || fail "cannot read $MANIFEST_NAME for Vasle $VERSION. Check release availability and the connection or staged files."

command -v sha256sum >/dev/null 2>&1 || fail "sha256sum is required"
if [ "$PKG_MANAGER" = opkg ] || [ "$ONLINE" = 1 ]; then
	if [ -z "$VASLE_USIGN_PUBLIC_KEY" ]; then
		VASLE_USIGN_PUBLIC_KEY="$TMP_DIR/vasle-usign.pub"
		fetch_asset "${MANIFEST_URL%/*}/vasle-usign.pub" "$VASLE_USIGN_PUBLIC_KEY" || fail "could not download usign key"
	fi
	[ -r "$VASLE_USIGN_PUBLIC_KEY" ] || fail "cannot read VASLE_USIGN_PUBLIC_KEY; refusing unsigned installation"
	[ "$(sha256sum "$VASLE_USIGN_PUBLIC_KEY" | awk '{print $1}')" = c1a3c49a6c9589aa1c7a3e57c780e1cdee902318cd0e10eb9b922f92b93538fa ] || fail "unexpected usign key"
	command -v usign >/dev/null 2>&1 || fail "usign is unavailable; refusing unsigned installation"
	MANIFEST_SIGNATURE="$TMP_DIR/manifest.txt.sig"
	fetch_asset "$MANIFEST_URL.sig" "$MANIFEST_SIGNATURE" || fail "could not download the signed manifest; refusing installation"
	usign -V -m "$MANIFEST_FILE" -p "$VASLE_USIGN_PUBLIC_KEY" -x "$MANIFEST_SIGNATURE" >/dev/null 2>&1 || fail "release manifest signature verification failed; refusing installation"
fi

manifest_value() {
	key=$1
	awk -F= -v key="$key" '
		$1 == key { count++; value=substr($0, index($0, "=") + 1) }
		END { if (count != 1) exit 1; print value }
	' "$MANIFEST_FILE"
}

M_VERSION=$(manifest_value version) || fail "manifest has missing or duplicate version field"
M_RELEASE=$(manifest_value openwrt_release) || fail "manifest has missing or duplicate OpenWrt release field"
M_MANAGER=$(manifest_value package_manager) || fail "manifest has missing or duplicate package manager field"
M_PACKAGE=$(manifest_value package) || fail "manifest has missing or duplicate package field"
M_SHA256=$(manifest_value sha256) || fail "manifest has missing or duplicate SHA-256 field"
M_MIN_FREE=$(manifest_value min_free_kb) || fail "manifest has missing or duplicate minimum storage field"
M_MIN_MEM=$(manifest_value min_mem_kb) || fail "manifest has missing or duplicate minimum memory field"

[ "$M_VERSION" != latest ] && valid_version "$M_VERSION" || fail "manifest contains an invalid version"
[ "$VERSION" = latest ] || [ "$VERSION" = "$M_VERSION" ] || fail "manifest version does not match requested version"
[ "$M_RELEASE" = "$DIST_RELEASE" ] || fail "release manifest is for OpenWrt $M_RELEASE, not $DIST_RELEASE"
[ "$M_MANAGER" = "$PKG_MANAGER" ] || fail "release manifest uses $M_MANAGER, not $PKG_MANAGER"
case "$M_PACKAGE" in
	luci-app-vasle_*_all.apk|luci-app-vasle_*_all.ipk) ;;
	*) fail "manifest package name is invalid" ;;
esac
case "$M_PACKAGE" in
	*/*|*..*|*[!A-Za-z0-9._+-]*) fail "manifest package name contains unsafe characters" ;;
esac
case "$M_SHA256" in
	*[!0-9a-fA-F]*|'') fail "manifest SHA-256 is invalid" ;;
esac
[ "${#M_SHA256}" -eq 64 ] || fail "manifest SHA-256 must contain 64 hexadecimal characters"
case "$M_MIN_FREE" in ''|*[!0-9]*) fail "manifest minimum storage is invalid" ;; esac
case "$M_MIN_MEM" in ''|*[!0-9]*) fail "manifest minimum memory is invalid" ;; esac
[ "$FREE_KB" -ge "$M_MIN_FREE" ] || fail "insufficient writable storage (need ${M_MIN_FREE} KiB, have ${FREE_KB} KiB). Free space on $STORAGE_PATH and retry."
[ "$MEM_KB" -ge "$M_MIN_MEM" ] || fail "insufficient available memory (need ${M_MIN_MEM} KiB, have ${MEM_KB} KiB). Free memory and retry."

case "$PKG_MANAGER:$M_PACKAGE" in
	apk:luci-app-vasle_"${M_VERSION}"-openwrt-"${DIST_RELEASE}"_all.apk|opkg:luci-app-vasle_"${M_VERSION}"-openwrt-"${DIST_RELEASE}"_all.ipk) ;;
	*) fail "manifest package format does not match this package manager" ;;
esac

PACKAGE_FILE="$TMP_DIR/$M_PACKAGE"
if [ -n "$STAGED" ]; then
	current=$(cat /usr/share/vasle/VERSION)
	awk -v old="$current" -v new="$M_VERSION" -v action="$STAGED" '
		BEGIN {
			if (split(old,a,"[.]") != 3 || split(new,b,"[.]") != 3) exit 1
			for (i=1;i<=3;i++) {
				if (a[i] !~ /^(0|[1-9][0-9]*)$/ || b[i] !~ /^(0|[1-9][0-9]*)$/ || length(a[i])>8 || length(b[i])>8) exit 1
				if (!delta) delta=(b[i]+0)-(a[i]+0)
			}
			exit !((action=="update" && delta>0) || (action=="rollback" && delta<0))
		}' || fail "expected a stable version in the requested direction"
	[ "$XRAY_INSTALLED" = 1 ] || fail "app changes require package-managed Xray"
fi
PACKAGE_URL=$(printf '%s/%s' "${MANIFEST_URL%/*}" "$M_PACKAGE")
say "Retrieving and verifying $M_PACKAGE"
fetch_asset "$PACKAGE_URL" "$PACKAGE_FILE" || fail "package download failed; no package was installed"
ACTUAL_SHA256=$(sha256sum "$PACKAGE_FILE" | awk '{ print $1 }')
[ "$(printf '%s' "$ACTUAL_SHA256" | tr 'A-F' 'a-f')" = "$(printf '%s' "$M_SHA256" | tr 'A-F' 'a-f')" ] || fail "package checksum mismatch; refusing installation"

if [ "$PKG_MANAGER" = apk ]; then
	APK_KEYS="$TMP_DIR/keys"
	mkdir "$APK_KEYS" || fail "cannot create temporary keyring"
	fetch_asset "${MANIFEST_URL%/*}/vasle-apk.pem" "$APK_KEYS/vasle-apk.pem" || fail "could not download APK key"
	[ "$(sha256sum "$APK_KEYS/vasle-apk.pem" | awk '{print $1}')" = af86fd8c0360b36f2c483bb32aece4592047aba6522169b8f4c52a8f9ed4ac3a ] || fail "unexpected APK key"
	apk verify --keys-dir "$APK_KEYS" "$PACKAGE_FILE" || fail "publisher APK signature verification failed"
	apk adbdump "$PACKAGE_FILE" >"$TMP_DIR/info" || fail "cannot read APK metadata"
	grep -Fxq '  name: luci-app-vasle' "$TMP_DIR/info" &&
		grep -Fxq '  arch: noarch' "$TMP_DIR/info" &&
		awk -v v="$M_VERSION" '/^  version: / { sub(/-r[0-9]+$/, "", $2); if ($2 == v) ok=1 } END { exit !ok }' "$TMP_DIR/info" || fail "APK metadata mismatch"
fi

if [ -z "$STAGED" ]; then
	say "Refreshing $PKG_MANAGER indexes and checking dependencies"
	if [ "$PKG_MANAGER" = apk ]; then
		# Only add system keys after authenticating the local package independently.
		cp -L /etc/apk/keys/* "$APK_KEYS/" || fail "could not copy trusted feed keys"
		apk update || fail "could not refresh trusted APK package indexes; no package was installed"
		apk --simulate --keys-dir "$APK_KEYS" add "$PACKAGE_FILE" || fail "APK cannot resolve installation. Check the errors above and your OpenWrt feeds."
	else
		opkg update || fail "could not refresh trusted opkg package indexes; no package was installed"
		opkg --noaction install "$PACKAGE_FILE" || fail "opkg cannot resolve installation. Check the errors above and your OpenWrt feeds."
	fi
fi

backup_path() {
	source_path=$1
	[ -e "$source_path" ] || return 0
	if [ -L "$source_path" ] || { [ -d "$source_path" ] && [ -n "$(find "$source_path" -type l 2>/dev/null)" ]; }; then
		fail "refusing to back up a symbolic-link settings path"
	fi
	backup_path="$BACKUP_DIR$source_path"
	mkdir -p "$(dirname "$backup_path")" || fail "cannot create backup directory"
	if [ -d "$source_path" ]; then
		cp -Rp "$source_path" "$backup_path" || fail "cannot back up $source_path. Check free space and permissions."
	else
		cp -p "$source_path" "$backup_path" || fail "cannot back up $source_path. Check free space and permissions."
	fi
}

restore_existing_settings() {
	for restore_path in /etc/config/vasle /etc/config/vpn_manager /etc/vasle /etc/vpn-manager; do
		backup_path="$BACKUP_DIR$restore_path"
		if [ -L "$restore_path" ] || { [ -d "$restore_path" ] && [ -n "$(find "$restore_path" -type l 2>/dev/null)" ]; }; then
			say "WARNING: refusing to restore through a symbolic link at a saved settings path"
			continue
		fi
		if [ -d "$backup_path" ]; then
			mkdir -p "$restore_path"
			cp -Rp "$backup_path/." "$restore_path/" || say "WARNING: could not fully restore $restore_path"
		elif [ -f "$backup_path" ]; then
			mkdir -p "$(dirname "$restore_path")"
			cp -p "$backup_path" "$restore_path" || say "WARNING: could not restore $restore_path"
		fi
	done

}

if [ -L /root/vasle-backups ]; then
	fail "refusing to store settings backups through a symbolic link"
fi
mkdir -p /root/vasle-backups && chmod 700 /root/vasle-backups || fail "cannot prepare /root/vasle-backups"
BACKUP_DIR="/root/vasle-backups/install-$(date +%Y%m%d%H%M%S)-$$"
mkdir "$BACKUP_DIR" && chmod 700 "$BACKUP_DIR" || fail "cannot prepare $BACKUP_DIR"
for path in /etc/config/vasle /etc/config/vpn_manager /etc/vasle /etc/vpn-manager; do
	backup_path "$path"
done

say "Saved existing Vasle/legacy settings to $BACKUP_DIR"
say "Installing $M_PACKAGE through $PKG_MANAGER"
INSTALL_TRANSACTION=1
if [ -n "$STAGED" ] && [ "$PKG_MANAGER" = apk ]; then
	apk --no-network --repositories-file /dev/null --keys-dir "$APK_KEYS" add "$PACKAGE_FILE"
elif [ "$STAGED" = rollback ]; then
	opkg install --force-downgrade "$PACKAGE_FILE"
elif [ "$PKG_MANAGER" = apk ]; then
	if [ "$REPAIR" = 1 ]; then
		apk add --keys-dir "$APK_KEYS" --reinstall "$PACKAGE_FILE"
	else
		apk add --keys-dir "$APK_KEYS" "$PACKAGE_FILE"
	fi
else
	if [ "$REPAIR" = 1 ]; then
		opkg install --force-reinstall "$PACKAGE_FILE"
	else
		opkg install "$PACKAGE_FILE"
	fi
fi || {
	restore_existing_settings
	fail "package manager installation failed; existing settings were restored where possible; backup: $BACKUP_DIR"
}
INSTALL_TRANSACTION=0
say "Verifying installation"
[ "$(cat /usr/share/vasle/VERSION 2>/dev/null)" = "$M_VERSION" ] && [ -x /usr/bin/vasle ] ||
	fail "installed version mismatch or missing Vasle CLI. Inspect $PKG_MANAGER and $BACKUP_DIR before retrying."

if [ -e /etc/config/vpn_manager ] || [ -e /etc/vpn-manager/data.json ]; then
	MIGRATION_STATUS=$(cat /etc/vasle/migration-status 2>/dev/null || true)
	if [ "$MIGRATION_STATUS" != complete ]; then
		say 'Package installation completed, but legacy VPN Manager migration is incomplete.'
		say 'The original legacy configuration was preserved; inspect /etc/vasle/migration-status and migration logs before retrying.'
		say "Settings backup: $BACKUP_DIR"
		exit 2
	fi
fi

say "Installed Vasle $M_VERSION successfully"
say "Open LuCI and navigate to Services → Vasle. Traffic interception remains off until explicitly enabled."
say "Settings backup: $BACKUP_DIR"
