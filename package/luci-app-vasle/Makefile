# Read the single project version source while building from an OpenWrt SDK/feed.
VASLE_PACKAGE_DIR := $(realpath $(dir $(lastword $(MAKEFILE_LIST))))
VASLE_SOURCE_ROOT := $(realpath $(VASLE_PACKAGE_DIR)/../..)
# APK reserves '-' to separate the package revision. Normalize SemVer prerelease
# identifiers (for example 1.0.0-rc.1) to OpenWrt/APK's sortable form (1.0.0_rc1).
PKG_VERSION := $(strip $(shell cat $(VASLE_SOURCE_ROOT)/VERSION 2>/dev/null | tr -d '\r\n' | sed -E 's/-([[:alpha:]]+)\.([0-9]+)/_\1\2/g'))
ifeq ($(PKG_VERSION),)
$(error Missing $(VASLE_SOURCE_ROOT)/VERSION)
endif

include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-vasle
PKG_RELEASE:=1
PKG_LICENSE:=GPL-3.0-or-later
PKG_MAINTAINER:=Vasle contributors
PKG_SKIP_DOWNLOAD:=1

include $(INCLUDE_DIR)/package.mk

define Package/luci-app-vasle
	PKGARCH:=all
	SECTION:=luci
	CATEGORY:=LuCI
	SUBMENU:=3. Applications
	TITLE:=Vasle Xray VPN Manager
	USERID:=:vasle-xray
	DEPENDS:=+luci-base +rpcd-mod-luci +firewall4 +nftables +ip-full +jsonfilter +curl +usign +coreutils-stat +xray-core +v2ray-geoip +kmod-nft-tproxy +kmod-nft-fib
endef

define Package/luci-app-vasle/description
Native LuCI VPN management, Xray profile/subscription parsing, and experimental
Vasle-owned Xray and firewall services for OpenWrt. Runtime integration remains
under development; see the repository compatibility matrix before installation.
endef

define Package/luci-app-vasle/conffiles
/etc/config/vasle
/etc/vasle/data.json
endef

define Package/luci-app-vasle/prerm
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
# The APK SDK installs prerm only as pre-deinstall. Upgrades use preinst.
$(if $(filter y,$(CONFIG_USE_APK)),set -- remove,:)
case "$${1:-}" in
	upgrade) exit 0 ;;
	remove|deinstall) ;;
	*) echo 'Vasle: refusing package removal because the package manager action is unknown.' >&2; exit 1 ;;
esac
/etc/init.d/vasle stop >/dev/null 2>&1 || { echo 'Vasle: could not safely remove owned network state; package removal was stopped.' >&2; exit 1; }
/usr/libexec/vasle/network release >/dev/null 2>&1 || exit 1
/etc/init.d/vasle-xray stop >/dev/null 2>&1 || { echo 'Vasle: could not safely stop managed Xray; package removal was stopped.' >&2; exit 1; }
exit 0
endef

define Package/luci-app-vasle/preinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
for path in /etc/vasle /etc/vasle/data.json /etc/vasle/migration-status /etc/vasle/migration /etc/vasle/migration/v1 /etc/config/vasle; do
	if [ -L "$$path" ]; then
		echo "Vasle: refusing to install through symbolic link $$path" >&2
		exit 1
	fi
done
exit 0
endef

define Package/luci-app-vasle/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
if [ -L /etc/vasle ]; then
	echo 'Vasle: refusing to set permissions through a symbolic link at /etc/vasle' >&2
	exit 1
fi
if ! grep -q '^vasle-xray:' /etc/group; then
	. /lib/functions.sh
	group_add_next vasle-xray >/dev/null || exit 1
fi
mkdir -p /etc/vasle
[ -d /etc/vasle ] && [ ! -L /etc/vasle ] || { echo 'Vasle: unsafe data directory' >&2; exit 1; }
chmod 700 /etc/vasle || { echo 'Vasle: could not secure data directory' >&2; exit 1; }
if [ -e /etc/vasle/data.json ] || [ -L /etc/vasle/data.json ]; then
	[ -f /etc/vasle/data.json ] && [ ! -L /etc/vasle/data.json ] || { echo 'Vasle: unsafe data file' >&2; exit 1; }
	chmod 600 /etc/vasle/data.json || { echo 'Vasle: could not secure data file' >&2; exit 1; }
fi
if [ -x /usr/libexec/vasle/migrate ]; then
	MIGRATION_STATUS=/etc/vasle/migration-status
	if [ -L "$$MIGRATION_STATUS" ]; then
		logger -t vasle 'migration status path is a symlink; migration was not attempted'
	else
		rm -f "$$MIGRATION_STATUS" || { logger -t vasle 'could not clear stale migration status'; exit 1; }
		STATUS_TMP=$$(mktemp /etc/vasle/.migration-status.XXXXXX 2>/dev/null || true)
		if [ -n "$$STATUS_TMP" ]; then
			if /usr/libexec/vasle/migrate; then
				printf '%s\n' complete >"$$STATUS_TMP"
			else
				printf '%s\n' failed >"$$STATUS_TMP"
				logger -t vasle 'legacy state migration did not complete; source data was preserved'
				echo 'Vasle: legacy migration failed; source data was preserved.' >&2
			fi
			chmod 600 "$$STATUS_TMP" && mv -f "$$STATUS_TMP" "$$MIGRATION_STATUS" || {
				rm -f "$$STATUS_TMP"
				logger -t vasle 'could not persist legacy migration status'
			}
		else
			logger -t vasle 'could not create migration status file'
		fi
	fi
fi
/usr/libexec/vasle/reconcile-cron >/dev/null 2>&1 || logger -t vasle 'could not reconcile scheduled Vasle jobs'
if [ "$$(uci -q get vasle.main.enabled 2>/dev/null || echo 0)" != 1 ]; then
	/etc/init.d/vasle disable >/dev/null 2>&1 || logger -t vasle 'could not disable Vasle autostart while interception is disabled'
	/etc/init.d/vasle-xray disable >/dev/null 2>&1 || logger -t vasle 'could not disable Xray autostart while Vasle is disabled'
fi
rm -f /tmp/luci-indexcache.*
rm -rf /tmp/luci-modulecache
/etc/init.d/rpcd reload >/dev/null 2>&1 || true
exit 0
endef

define Package/luci-app-vasle/postrm
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
$(if $(filter y,$(CONFIG_USE_APK)),set -- remove,:)
if [ "$${1:-}" = remove ]; then
	rm -f /etc/rc.d/S97vasle /etc/rc.d/K10vasle /etc/rc.d/S95vasle-xray /etc/rc.d/K10vasle-xray
	CRON=/etc/crontabs/root
	TMP=$$(mktemp /etc/crontabs/.root.vasle-remove.XXXXXX 2>/dev/null || true)
	if [ -n "$$TMP" ] && [ -f "$$CRON" ]; then
		awk '
		function is_refresh(line, service) {
			return line ~ ("^[^#]*[/]usr/bin/ubus call luci[.]" service " refreshAll ")
		}
		{
			if (pending != "") {
				if ($$0 == pending_marker) { pending = ""; pending_marker = ""; next }
				print pending
				pending = ""
				pending_marker = ""
			}
			if ($$0 ~ /# vasle app update$$/ && index($$0, "/usr/bin/vasle scheduled-update ")) next
			if ($$0 ~ /# vasle tunnel health$$/ && $$0 ~ /luci[.]vasle healthCheck /) next
			if (is_refresh($$0, "vasle") && $$0 ~ /# vasle subscription refresh$$/) next
			if (is_refresh($$0, "vpn_manager") && $$0 ~ /# vpn-manager subscription refresh$$/) next
			if (is_refresh($$0, "vasle")) { pending = $$0; pending_marker = "# vasle subscription refresh"; next }
			if (is_refresh($$0, "vpn_manager")) { pending = $$0; pending_marker = "# vpn-manager subscription refresh"; next }
			print
		}
		END { if (pending != "") print pending }
		' "$$CRON" >"$$TMP" || exit 0
		if ! cmp -s "$$CRON" "$$TMP"; then
			chmod 600 "$$TMP"
			mv -f "$$TMP" "$$CRON"
			/etc/init.d/cron restart >/dev/null 2>&1 || true
		else
			rm -f "$$TMP"
		fi
	elif [ -n "$$TMP" ]; then
		rm -f "$$TMP"
	fi
fi
rm -f /tmp/luci-indexcache.*
rm -rf /tmp/luci-modulecache
/etc/init.d/rpcd reload >/dev/null 2>&1 || true
exit 0
endef

define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
endef

define Build/Configure
endef

define Build/Compile
endef

define Package/luci-app-vasle/install
	$(INSTALL_DIR) $(1)/etc/config
	$(INSTALL_CONF) $(VASLE_SOURCE_ROOT)/root/etc/config/vasle $(1)/etc/config/vasle
	$(INSTALL_DIR) $(1)/etc/vasle
	$(INSTALL_CONF) $(VASLE_SOURCE_ROOT)/root/etc/vasle/data.json $(1)/etc/vasle/data.json
	$(INSTALL_DIR) $(1)/usr/share/vasle
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/install.sh $(1)/usr/share/vasle/install.sh
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/VERSION $(1)/usr/share/vasle/VERSION
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/root/usr/share/vasle/app-update.uc $(1)/usr/share/vasle/app-update.uc
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/root/usr/share/vasle/check-backup.uc $(1)/usr/share/vasle/check-backup.uc

	$(INSTALL_DIR) $(1)/etc/init.d
	$(INSTALL_BIN) $(VASLE_SOURCE_ROOT)/root/etc/init.d/vasle $(1)/etc/init.d/vasle
	$(INSTALL_BIN) $(VASLE_SOURCE_ROOT)/root/etc/init.d/vasle-xray $(1)/etc/init.d/vasle-xray

	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(VASLE_SOURCE_ROOT)/root/usr/bin/vasle $(1)/usr/bin/vasle
	$(INSTALL_DIR) $(1)/usr/libexec/vasle
	$(INSTALL_BIN) $(VASLE_SOURCE_ROOT)/root/usr/libexec/vasle/migrate $(1)/usr/libexec/vasle/migrate
	$(INSTALL_BIN) $(VASLE_SOURCE_ROOT)/root/usr/libexec/vasle/restore $(1)/usr/libexec/vasle/restore
	$(INSTALL_BIN) $(VASLE_SOURCE_ROOT)/root/usr/libexec/vasle/network $(1)/usr/libexec/vasle/network
	$(INSTALL_BIN) $(VASLE_SOURCE_ROOT)/root/usr/libexec/vasle/reconcile-cron $(1)/usr/libexec/vasle/reconcile-cron
	$(INSTALL_BIN) $(VASLE_SOURCE_ROOT)/root/usr/libexec/vasle/xray-run $(1)/usr/libexec/vasle/xray-run
	$(INSTALL_BIN) $(VASLE_SOURCE_ROOT)/root/usr/libexec/vasle/real-delay $(1)/usr/libexec/vasle/real-delay

	$(INSTALL_DIR) $(1)/usr/share/rpcd/ucode $(1)/usr/share/rpcd/acl.d $(1)/usr/share/luci/menu.d
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/root/usr/share/rpcd/ucode/luci.vasle.uc $(1)/usr/share/rpcd/ucode/luci.vasle.uc
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/root/usr/share/rpcd/acl.d/luci-app-vasle.json $(1)/usr/share/rpcd/acl.d/luci-app-vasle.json
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/root/usr/share/luci/menu.d/luci-app-vasle.json $(1)/usr/share/luci/menu.d/luci-app-vasle.json

	$(INSTALL_DIR) $(1)/www/luci-static/resources/view $(1)/www/luci-static/resources/vasle
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/htdocs/luci-static/resources/view/vasle.js $(1)/www/luci-static/resources/view/vasle.js
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/htdocs/luci-static/resources/view/vasle.css $(1)/www/luci-static/resources/view/vasle.css
	$(INSTALL_DATA) $(VASLE_SOURCE_ROOT)/htdocs/luci-static/resources/vasle/profile.js $(1)/www/luci-static/resources/vasle/profile.js
endef

$(eval $(call BuildPackage,luci-app-vasle))
