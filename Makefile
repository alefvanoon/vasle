.PHONY: test syntax check package

NODE ?= node
OPENWRT_BUILDROOT ?=

test:
	$(NODE) --test tests/*.test.js

syntax:
	find htdocs -type f -name '*.js' -print0 | xargs -0 -r -n1 $(NODE) --check
	find . -path './.git' -prune -o -type f -name '*.sh' -print0 | xargs -0 -r -n1 sh -n
	for f in root/usr/bin/vasle root/usr/libexec/vasle/* root/etc/init.d/vasle*; do [ ! -f "$$f" ] || sh -n "$$f"; done

check: test syntax
	git diff --check HEAD

package:
	@test -n "$(OPENWRT_BUILDROOT)" || { echo 'Set OPENWRT_BUILDROOT to an OpenWrt buildroot with this package linked under package/'; exit 2; }
	$(MAKE) -C "$(OPENWRT_BUILDROOT)" package/luci-app-vasle/compile V=s
