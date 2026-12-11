# Vasle

Vasle is being developed as a lightweight Xray VPN manager for OpenWrt, with a native LuCI interface, subscription and server management, DNS/routing controls, and safe service lifecycle management.

> **Release status: engineering prerelease.** No OpenWrt target is supported yet, and the clean-router install/connect/update flows are not verified. Do not install this checkout on a production router.

## Installation

A public, versioned installer command is planned to look like this:

```sh
wget -O /tmp/vasle-install.sh https://raw.githubusercontent.com/OWNER/vasle/main/install.sh && sh /tmp/vasle-install.sh
```

`OWNER` is intentionally a placeholder. The repository owner and public release source must be confirmed before this command can work. The current development checkout is not ready for deployment. See [compatibility](docs/compatibility.md) for the actual verification status.

## Current code baseline

The current tree includes VLESS/VMess link and Base64 subscription parsing, server selection/favorites, latency checks, Xray DNS/routing editors, diagnostics, and an optional Arman VPN adapter. The LuCI provider lifecycle now generates a Vasle-owned `/etc/vasle/xray.json`, validates it with Xray, starts a supervised `vasle-xray` service, and activates the dedicated `inet vasle` firewall/policy-routing helper only after a selected server is ready. Package-managed Xray Core is used as a dependency; external Xray configuration and services are not adopted or overwritten.

This remains an engineering prerelease. The root installer and standard package recipe exist, but there is no configured publisher/release source or release-signing setup, no successful OpenWrt SDK build, and no OpenWrt runtime or hardware verification. Vasle application and Xray software updaters, import/restore/repair, and tested rollback are not implemented. The CLI reports those missing operations instead of pretending they work. The managed network helper bypasses LAN DNS port 53; DNS leak protection, router-originated interception, and multiple LAN interfaces are not provided. Do not install this checkout on a production router.

The Firefox VPN adapter is optional and is not included in the clean-install path. Its current upstream requirements and security limitations are described in [Firefox VPN integration](docs/firefox-vpn.md).

## Updating and removing

The Settings page does not yet update Vasle or Xray Core. Subscription refresh is a separate feature. The CLI has `vasle backup` and `vasle uninstall`; uninstall preserves Vasle data by default, while the explicit `--purge` option deletes it. Neither package removal nor archive recovery has been tested on OpenWrt. See [updates](docs/updates.md) and [backup/recovery](docs/recovery.md).

## Documentation

- [Installation status and pinned versions](docs/installation.md)
- [Architecture and ownership](docs/architecture.md)
- [Networking and DNS limitations](docs/networking.md)
- [Compatibility matrix](docs/compatibility.md)
- [Development and testing](docs/development.md)

## Compatibility

No OpenWrt release, package manager, CPU architecture, or device is currently declared supported for Vasle. OpenWrt 25.12 is the intended first target; the application package and runtime have not been verified there. See the [compatibility matrix](docs/compatibility.md); do not infer support from Xray's upstream binaries or from historical router checks of the predecessor.

OpenWrt 25.12 uses `apk`; OpenWrt 24.10 reached end of life in September 2026. See the [OpenWrt 25.12 release announcement](https://lists.openwrt.org/pipermail/openwrt-announce/2026-March/000081.html) and [OpenWrt security support notice](https://lists.openwrt.org/pipermail/openwrt-announce/2026-December/000091.html).

## Development checks

The host-side regression suite is:

```sh
node --test tests/*.test.js
```

The CI workflow is configured for JavaScript and shell syntax checks, ShellCheck, a pinned Ucode compiler, and a pinned Gitleaks scan of the checked-out source tree with findings redacted. It does not scan Git history or ignored local files; the history still requires separate privacy remediation. The workflow has not run on GitHub in this workspace. These checks do not validate live rpcd/Ucode APIs, procd service lifecycle, apk/opkg installation, Xray configuration on a router, DNS, firewall4/nftables, or real network recovery. Those checks require an isolated OpenWrt environment; physical device and WAN testing are still required before a stable release.

See [development and testing](docs/development.md) for setup and current test limits. No router integration test should use a personal production router.

## Security and privacy

Never commit a subscription URL, server UUID, password, token, private key, router backup, or unredacted log. Subscription URLs and Xray profiles are secrets. The repository history and release artifacts must be reviewed before any public release. See [SECURITY.md](SECURITY.md) for reporting guidance and the current support status.

## Licensing

A compatible open-source license has not yet been granted in this repository. The proposed license is documented in [the licensing decision](docs/licensing.md); a rights holder must approve it before public redistribution.

## Contributing

Contributions are welcome after the project has a confirmed license and a safe public repository. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) for the local workflow and network-safety constraints. See [CHANGELOG.md](CHANGELOG.md) for work in progress.
