.PHONY: test syntax check package frontend shellcheck

NODE ?= node
OPENWRT_BUILDROOT ?=
RUNNER_TEST := tests/vasle-xray-service.test.mts

test:
	$(NODE) --experimental-strip-types tools/build-rpc.mts --check
	$(NODE) --experimental-strip-types --test $(filter-out $(RUNNER_TEST),$(wildcard tests/*.test.mts))
	# Keep real child-process shutdown deadlines independent of other fixtures.
	$(NODE) --experimental-strip-types --test $(RUNNER_TEST)

syntax:
	find htdocs -type f -name '*.js' -print0 | xargs -0 -r -n1 $(NODE) --check
	find . \( -path './.git' -o -path './node_modules' \) -prune -o -type f -name '*.sh' -print0 | xargs -0 -r -n1 sh -n
	for f in root/usr/bin/vasle root/usr/libexec/vasle/* root/etc/init.d/vasle*; do [ ! -f "$$f" ] || sh -n "$$f"; done

frontend:
	npm run check:frontend

shellcheck:
	shellcheck --severity=warning --shell=sh install.sh root/usr/bin/vasle \
		root/usr/libexec/vasle/migrate root/usr/libexec/vasle/network \
		root/usr/libexec/vasle/reconcile-cron root/usr/libexec/vasle/xray-run \
		root/etc/init.d/vasle root/etc/init.d/vasle-xray

check: test syntax frontend
	git diff --check HEAD

package:
	@test -n "$(OPENWRT_BUILDROOT)" || { echo 'Set OPENWRT_BUILDROOT to an OpenWrt buildroot with this package linked under package/'; exit 2; }
	$(MAKE) -C "$(OPENWRT_BUILDROOT)" package/luci-app-vasle/compile V=s
