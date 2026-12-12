#!/bin/sh
# For openwrt-smoke.sh only. No dependency metadata or SDK default hooks.
set -eu
umask 077
work=$1
apk=$2
sed -n '/^define Package\/luci-app-vasle\/\(install\|preinst\|prerm\|postrm\)$/,/^endef$/p' package/luci-app-vasle/Makefile > "$work/package.mk"
cat >> "$work/package.mk" <<'MAKE'
INSTALL_DIR := install -d -m0755
INSTALL_CONF := install -m0600
INSTALL_DATA := install -m0644
INSTALL_BIN := install -m0755
CONFIG_USE_APK := y
$(file >apk-prerm,$(Package/luci-app-vasle/prerm))
$(file >preinst,$(Package/luci-app-vasle/preinst))
$(file >postrm,$(Package/luci-app-vasle/postrm))
stage:
	$(call Package/luci-app-vasle/install,payload)
MAKE
make -s -C "$work" -f package.mk VASLE_SOURCE_ROOT="$PWD" stage
version=$(cat VERSION)
cd "$work"
mkdir keys
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out fixture.key 2>/dev/null
openssl pkey -in fixture.key -pubout -out keys/fixture.pem
fixture_pin=$(sha256sum keys/fixture.pem | cut -d ' ' -f1)
sed -i "s/af86fd8c0360b36f2c483bb32aece4592047aba6522169b8f4c52a8f9ed4ac3a/$fixture_pin/" payload/usr/share/vasle/install.sh
for revision in 1 2; do
	if [ "$revision" = 2 ]; then
		version=$(echo "$version" | awk -F. '{ print $1 "." $2 "." ($3+1) }')
		echo "$version" >payload/usr/share/vasle/VERSION
	fi
	"$apk" mkpkg -I name:luci-app-vasle -I "version:$version-r$revision" -I arch:noarch \
		-F payload --sign-key fixture.key -o "fixture$revision.apk" \
		-s pre-install:preinst -s post-install:postinst \
		-s pre-upgrade:preinst -s post-upgrade:postinst \
		-s pre-deinstall:apk-prerm -s post-deinstall:postrm
	echo "$version" >"version$revision"
done
tar -rf source.tar keys/fixture.pem fixture1.apk fixture2.apk version1 version2
