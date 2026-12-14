# Development and testing

## Host prerequisites

- Node.js 22.13 or later in the 22.x series with npm for frontend builds and the built-in test runner.
- A POSIX shell for syntax-checking shell scripts.
- OpenWrt SDKs and isolated OpenWrt images for package and runtime integration work.

The router itself is not a development test environment. Use sanitized fixtures and disposable VMs/containers for integration work. Never paste subscription URLs, UUIDs, router backups, keys, or logs into tests or CI.

## Host checks

From the repository root:

```sh
npm ci --ignore-scripts
make check
```

`make check` runs the host suite, Prettier and type-aware ESLint checks, strict TypeScript compilation, generated-asset verification, JavaScript and shell syntax checks, and tracked-file whitespace validation. GitHub CI additionally builds a pinned upstream Ucode compiler and compiles the rpcd module to bytecode. That checks source syntax but does not execute OpenWrt-specific `uci`, `luci.sys`, or ubus modules.

CI also runs `sh tests/provider-runtime.sh` and `sh tests/health-runtime.sh` to exercise provider transitions, monitoring and recovery with in-memory service doubles. Set `UCODE` to the host interpreter path. With Xray installed, `sh tests/xray-protection.sh` validates a synthetic protection configuration offline.

For an offline LAN DNS test on Linux, run `sh tests/lan-dns.sh` as an unprivileged user with user and network namespaces enabled. It requires Ucode, Xray, dnsmasq, dig, iproute2, nftables, unshare, nsenter and kernel TProxy support. The test creates isolated client and router namespaces. A loopback DNS fixture stands in for the proxy exit, and test subnets replace the GeoIP database. It checks TCP and UDP over IPv4 and IPv6, strict fallback blocking and explicit release.

## Offline OpenWrt smoke test

Download the [OpenWrt 25.12.6 x86-64 generic ext4 disk](https://downloads.openwrt.org/releases/25.12.6/targets/x86/64/openwrt-25.12.6-x86-64-generic-ext4-combined.img.gz). Place the [signed package index](https://downloads.openwrt.org/releases/25.12.6/packages/x86_64/packages/packages.adb), [coreutils](https://downloads.openwrt.org/releases/25.12.6/packages/x86_64/packages/coreutils-9.9-r2.apk), [coreutils-stat](https://downloads.openwrt.org/releases/25.12.6/packages/x86_64/packages/coreutils-stat-9.9-r2.apk) and [Xray Core](https://downloads.openwrt.org/releases/25.12.6/packages/x86_64/packages/xray-core-26.11.9-r1.apk) in a separate directory. From the repository root, run the following command on a Linux host with QEMU and GNU coreutils.

```sh
sh tools/openwrt-smoke.sh /path/to/openwrt-25.12.6-x86-64-generic-ext4-combined.img.gz /path/to/packages
```

The harness checks the image digest, boots a temporary copy twice without network adapters, and checks startup preferences, failed restart and explicit stop. Run the harness only. Its guest fixture writes to the disposable VM. The guest installs Xray and coreutils-stat from the offline package index, exercises the guard table lifecycle, and tests a synthetic Xray loopback route. It does not contact an external VPN server or verify actual LAN forwarding.

## LuCI frontend

Edit the TypeScript sources in `frontend/` using [Google's TypeScript style guide](https://google.github.io/styleguide/tsguide.html). Run `npm run build` after editing and include the regenerated LuCI JavaScript in the same commit. `npm run check:frontend` checks source formatting and compares the build output with the packaged assets byte for byte.

The generated assets keep LuCI's dependency directives and existing resource paths. The SDK packages those files directly. The compiler and its development dependencies are only needed on the build host.

## OpenWrt checks still needed

For each target row in the [compatibility matrix](compatibility.md), test package install/upgrade/uninstall, rpcd and ACL behavior, Ucode syntax/runtime, procd service startup and recovery, generated Xray configuration, configuration rollback, firewall4/nftables, IPv4/IPv6, TCP/UDP, DNS, and reboot/network/firewall reload behavior. Use an isolated environment first. Physical hardware is required for hardware-specific resource and network stability measurements.

Record exact commands, target image/SDK, test result, and whether the test is mocked, virtualized, or physical. Never convert “not run” into “passed.”

See [release process](releasing.md) for the current publication gate. The OpenWrt package workflow verifies the generated frontend before handing it to the SDK.

## Current limits

The host suite exercises profile parsing, UI interactions with stubbed RPC, migration and installer fixtures, an Xray supervisor with a fake binary, and a network helper with mocked nft/ip commands. It does not exercise a live rpcd process, the package manager, the kernel network stack, the actual Xray service, DNS resolution on OpenWrt, or real traffic forwarding. Local test results are not release approval.
