# Development and testing

## Host prerequisites

- Node.js with the built-in test runner.
- A POSIX shell for syntax-checking shell scripts.
- OpenWrt SDKs and isolated OpenWrt images for package and runtime integration work.

The router itself is not a development test environment. Use sanitized fixtures and disposable VMs/containers for integration work. Never paste subscription URLs, UUIDs, router backups, keys, or logs into tests or CI.

## Host checks

From the repository root:

```sh
node --test tests/*.test.js
node --check htdocs/luci-static/resources/view/vasle.js
node --check htdocs/luci-static/resources/vasle/profile.js
for file in install.sh root/usr/bin/vasle root/usr/libexec/vasle/* root/etc/init.d/vasle*; do
  [ ! -f "$file" ] || sh -n "$file"
done
```

`make check` runs the host suite, JavaScript and shell syntax checks, and tracked-file whitespace validation. GitHub CI additionally builds a pinned upstream Ucode compiler and compiles the rpcd module to bytecode. That checks source syntax but does not execute OpenWrt-specific `uci`, `luci.sys`, or ubus modules.

## OpenWrt checks still needed

For each target row in the [compatibility matrix](compatibility.md), test package install/upgrade/uninstall, rpcd and ACL behavior, Ucode syntax/runtime, procd service startup and recovery, generated Xray configuration, configuration rollback, firewall4/nftables, IPv4/IPv6, TCP/UDP, DNS, and reboot/network/firewall reload behavior. Use an isolated environment first. Physical hardware is required for hardware-specific resource and network stability measurements.

Record exact commands, target image/SDK, test result, and whether the test is mocked, virtualized, or physical. Never convert “not run” into “passed.”

See [release process](releasing.md) for the current publication gate. CI currently checks the source tree only; there is no package build or publishing workflow.

## Current limits

The host suite exercises profile parsing, UI interactions with stubbed RPC, migration and installer fixtures, an Xray supervisor with a fake binary, and a network helper with mocked nft/ip commands. It does not exercise a live rpcd process, the package manager, the kernel network stack, the actual Xray service, DNS resolution on OpenWrt, or real traffic forwarding. Local test results are not release approval.
