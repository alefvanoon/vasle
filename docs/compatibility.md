# Compatibility matrix

This matrix records evidence for the Vasle codebase. “Untested” means there is no verified build or runtime result for Vasle on that combination; it does not mean that OpenWrt or Xray itself lacks support.

| OpenWrt | Package manager | Firewall | CPU architecture | Vasle status | Notes |
| --- | --- | --- | --- | --- | --- |
| 25.12.x | apk | firewall4/nftables | All | **Target; unverified** | No Vasle SDK package build or isolated runtime test has been recorded. |
| 24.10.x | opkg | firewall4/nftables | All | **Unsupported for a stable release** | OpenWrt 24.10 reached end of life in September 2026. Historical predecessor testing is not a Vasle support claim. |
| 23.05.x and earlier | opkg | release-dependent | All | **Unsupported** | No Vasle package or runtime verification. These releases are outside the planned supported baseline. |
| Development snapshots | apk or other | release-dependent | All | **Unsupported** | Moving targets; no snapshot testing. |

## Architectures

No architecture is currently verified for Vasle. The intended package build matrix must be established using the OpenWrt SDK for each declared release and target. CPU architecture names alone are not sufficient: package ABI, endianness, instruction-set requirements, storage, and the selected Xray distribution also need verification.

| Architecture family | Vasle package build | Xray runtime | Product status |
| --- | --- | --- | --- |
| aarch64 / ARM64 | Untested | Untested as a Vasle install | Not supported yet |
| ARM 32-bit | Untested | Untested as a Vasle install | Not supported yet |
| x86_64 | Untested | Untested as a Vasle install | Not supported yet |
| MIPS / MIPS little-endian | Untested | Untested as a Vasle install | Not supported; compatibility must not be inferred |
| Other targets | Untested | Untested | Unsupported until individually verified |

## Evidence required to change a row

A row may move to **supported** only after all of the following are recorded for that exact release/target:

1. A reproducible package build with the matching OpenWrt SDK.
2. Install, upgrade, and removal tests in an isolated matching OpenWrt image using its native package manager.
3. rpcd/ubus ACL, Ucode parsing, procd lifecycle, Xray validation/rollback, and filesystem permission checks.
4. Firewall4/nftables, IPv4/IPv6, TCP/UDP, DNS, reboot/reload recovery, and router-management-access tests.
5. A physical-device check for any hardware-specific ABI, storage, memory, or WAN behavior that the virtual environment cannot prove.

OpenWrt changed from opkg to apk in 25.12. OpenWrt's release history identifies the package-manager change; its December 2026 support notice says 24.10 is end of life. See the [25.12 release announcement](https://lists.openwrt.org/pipermail/openwrt-announce/2026-March/000081.html), [version history](https://openwrt.org/about/history), and [security support notice](https://lists.openwrt.org/pipermail/openwrt-announce/2026-December/000091.html).
