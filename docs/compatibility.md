# Compatibility matrix

**No target is verified for production.** OpenWrt 25.12 with APK is the first target. The results below distinguish a package build, a limited device check, and tests in an offline virtual machine. Each result applies only to the environment and artifacts tested.

| OpenWrt | Target | Package manager | Recorded evidence | Status |
| --- | --- | --- | --- | --- |
| 25.12.6 | x86-64 | APK | Offline VM with disposable signed fixture packages and Xray loopback traffic | Partial integration coverage |
| 25.12.6 | mediatek/filogic · `aarch64_cortex-a53` | APK | Focused SDK build and limited device checks with earlier unsigned development packages | Development checks only |
| Other 25.12.x combinations | Other releases or targets | APK | No matching build and runtime evidence recorded | Unverified |
| 24.10.8 and 23.05.6 | x86-64 | opkg (IPK) | Experimental SDK build jobs defined. No verified IPK lifecycle on OpenWrt. | Unsupported |
| Other 24.10.x, 23.05.x, and earlier releases | All | Release-dependent | No verified Vasle release coverage | Unsupported |
| Development snapshots | All | Varies | No snapshot testing recorded | Unsupported |

## What the tests established

### OpenWrt 25.12.6 · x86-64

The offline guest exercised two boots, installation, upgrade and removal of signed fixture APKs, settings preservation, backup restore, and rollback after an injected failure. It also exercised LAN guard rules and measured Xray traffic through a local SOCKS hop.

A separate offline run used Xray 26.11.9-r2, real rpcd, procd and firewall4, and virtual LAN and WAN namespaces. It verified server hostname resolution, IPv4 and IPv6 LAN DNS, kill-switch drops during a crash, service respawn, firewall reload, disconnect and monitored fallback. The harness copied Vasle source files directly and used synthetic VLESS and HTTPS endpoints.

The guest had no external interfaces. The fixtures used disposable keys and omitted full SDK dependency metadata and default wrappers. These tests leave publisher authentication, installed LuCI and rpcd permissions, physical LAN and WAN traffic, public HTTPS, and recovery under real network failures unverified.

### OpenWrt 25.12.6 · Filogic ARM64

A focused SDK build produced an APK. Earlier development revisions passed limited checks for RPC registration, subscription refresh, Xray startup, and the presence of interception rules. Router-side connectivity checks did not establish VPN egress or DNS behavior for LAN clients.

Those packages were unsigned and predate the current release candidate. A clean signed installation, full dependency build, reboot recovery, and end-to-end client routing remain unverified.

## Other architectures

The [package recipe](../package/luci-app-vasle/Makefile) declares `PKGARCH:=all`. Xray Core, kernel modules, package feeds, and the device ABI still need to match. The Filogic result cannot be generalized to other ARM64 devices. No equivalent results are recorded for 32-bit ARM, MIPS, or MIPS little-endian targets.

See the [verification log](../DEVELOPMENT_PROGRESS.md), [release checklist](../RELEASE_CHECKLIST.md), and [installation guide](installation.md) for evidence and outstanding work.

## Evidence required to change a row

A row may move to **supported** only after all of the following are recorded for that exact release/target:

1. A reproducible package build with the matching OpenWrt SDK.
2. Install, upgrade, and removal tests in an isolated matching OpenWrt image using its native package manager.
3. rpcd/ubus ACL, Ucode parsing, procd lifecycle, Xray validation/rollback, and filesystem permission checks.
4. Firewall4/nftables, IPv4/IPv6, TCP/UDP, DNS, reboot/reload recovery, and router-management-access tests.
5. A physical-device check for any hardware-specific ABI, storage, memory, or WAN behavior that the virtual environment cannot prove.

OpenWrt changed from opkg to apk in 25.12. OpenWrt's release history identifies the package-manager change; its December 2026 support notice says 24.10 is end of life. See the [25.12 release announcement](https://lists.openwrt.org/pipermail/openwrt-announce/2026-March/000081.html), [version history](https://openwrt.org/about/history), and [security support notice](https://lists.openwrt.org/pipermail/openwrt-announce/2026-December/000091.html).
