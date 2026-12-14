# Vasle _(luci-app-vasle)_

A LuCI application for managing Xray profiles, subscriptions, and traffic routing on OpenWrt.

Vasle is an engineering prerelease. It ships as the `luci-app-vasle` OpenWrt package. The checkout name `openwrt-vpn-dashboard` dates from before the application was named Vasle.

## Table of Contents

- [Security](#security)
- [Background](#background)
- [Install](#install)
  - [Install script](#install-script)
  - [Development build](#development-build)
  - [Dependencies](#dependencies)
- [Usage](#usage)
  - [CLI](#cli)
- [Compatibility](#compatibility)
- [Updating and Recovery](#updating-and-recovery)
- [Contributing](#contributing)
- [License](#license)

## Security

Use an isolated OpenWrt environment for testing. Keep subscription URLs, server credentials, private keys, router backups, and unredacted logs out of commits, test fixtures, and CI artifacts. Public distribution requires a review of repository history and release artifacts. See the [security policy](SECURITY.md) for reporting guidance.

## Background

Vasle brings VLESS and VMess profiles, subscription refresh, favorites, latency checks, and Xray DNS and routing settings into LuCI. It validates its own Xray configuration before activation and manages a dedicated Xray service, nftables table, and policy routes. See the [architecture and ownership guide](docs/architecture.md) and the [optional Firefox VPN integration](docs/firefox-vpn.md).

## Install

The commands below use the **v0.1.0** installer. Installation also requires a signed package and a matching device manifest. The provisional checks require 48 MiB of writable space and 96 MiB of available RAM.

### Install script

Run the entire block as root over SSH on OpenWrt. It downloads [the v0.1.0 installer](https://github.com/alefvanoon/vasle/blob/v0.1.0/install.sh), verifies its SHA-256 checksum, and previews the package lookup. If verification fails, stop and do not run the downloaded script.

```sh
export VASLE_REPOSITORY=alefvanoon/vasle
installer=$(mktemp /tmp/vasle-install.XXXXXX) &&
  wget -O "$installer" https://raw.githubusercontent.com/alefvanoon/vasle/v0.1.0/install.sh &&
  echo "bdcf1e3ace10c3b0e42f06b6291cc9391f3ec67af82c075eaf55e5330edb8865  $installer" | sha256sum -c - &&
  sh "$installer" --version 0.1.0 --dry-run
```

The preview reports the device, available storage, memory, and manifest URL. It does not check whether the package is published. Once signed packages are published, continue in the same shell after a successful preview. The installer checks the [publisher keys](docs/installation.md) against built-in SHA-256 fingerprints.

```sh
sh "$installer" --version 0.1.0
```

Review the prompt before confirming. Xray Core is installed automatically from the configured feeds if needed. Vasle waits for you to select a server and connect.

**For v0.1.0**, install the GeoIP database before connecting, even if Xray is already installed. The original package omitted this dependency. Run the command for your package manager.

| Package manager | Command |
| --- | --- |
| APK | `apk update && apk add v2ray-geoip` |
| opkg | `opkg update && opkg install v2ray-geoip` |

### Development build

To build from source, link `package/luci-app-vasle` into the matching OpenWrt SDK’s `package/` directory and run this from the checkout root.

```sh
make package OPENWRT_BUILDROOT=/path/to/openwrt-sdk
```

Use the resulting package for isolated testing. See the [installation guide](docs/installation.md) for installer prerequisites and the [release process](docs/releasing.md) for GitHub Actions builds and publication requirements.

### Dependencies

Vasle depends on LuCI, rpcd, firewall4/nftables, Xray Core, the GeoIP database (`v2ray-geoip`), and the nftables TProxy and FIB kernel modules. Starting with package revision 0.1.0-r2, the router’s package manager installs all these dependencies from compatible configured feeds when they are available.

## Usage

Open **LuCI → Services → Vasle**, add a subscription or server, select a profile, and connect. Traffic interception starts only after a valid profile is selected and Vasle is enabled. Router-originated TCP and UDP can opt in under **Settings → Router traffic**. In this checkout, LAN DNS on TCP and UDP port 53 enters Xray in both modes. While disconnected, use **Settings → LAN protection and recovery** to opt into strict LAN DNS, the LAN kill switch or Xray monitoring and failover. Strict DNS sends all intercepted queries through the proxy to 1.1.1.1. With it off, public resolvers follow normal routing and private DNS destinations use 1.1.1.1 through the proxy. Local names may stop resolving. The original v0.1.0 release still blocks router DNS in strict mode. See the [networking guide](docs/networking.md) for routing and DNS behavior.

### CLI

Run these commands on an isolated OpenWrt system with Vasle installed.

```sh
vasle status
vasle doctor
```

## Compatibility

OpenWrt 25.12 with APK is the first target. The build workflow also defines experimental IPK builds for OpenWrt 24.10 and 23.05. Vasle’s application package is architecture-independent. Installation still depends on Xray and kernel modules for the router’s OpenWrt target. See the [compatibility matrix](docs/compatibility.md) and [release checklist](RELEASE_CHECKLIST.md) for verified coverage.

## Updating and Recovery

Subscription refresh is available in LuCI. Administrators can stage signed Vasle upgrades and downgrades for isolated testing. Xray Core updates remain separate and unavailable in Vasle. The CLI provides `vasle backup`, `vasle restore FILE` and `vasle uninstall`. Uninstall preserves Vasle data by default. See [updates](docs/updates.md) and [recovery](docs/recovery.md).

Reloading LuCI during an update restores the progress notice and Cancel button for users with write access. Cancellation keeps completed imports and discards any pending download when it finishes. The header shows the latest update counts for up to 15 minutes, until another refresh starts or the router reboots.

## Contributing

Use the issue forms for sanitized bug reports and feature requests. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md). Follow the [contribution guide](CONTRIBUTING.md) and [repository instructions](AGENTS.md). Use Node.js 22.13 or newer in the 22.x series and npm for the host checks.

```sh
npm ci --ignore-scripts
make check
```

See the [development guide](docs/development.md) for test coverage and the [changelog](CHANGELOG.md) for project changes.

## Interface language

Vasle uses LuCI translations first. For Persian pages (`fa` or `fa-IR`), it also includes a fallback catalog in `frontend/i18n.ts`. Untranslated text falls back to English. Server names, subscription names and log contents retain their original text.

## Tunnel counters

Disconnect Vasle and open **Settings → Tunnel traffic** to enable counters. When connected to Xray, Overview reports the proxy outbound's upload and download since Xray started. These totals include health probes and reset on process restart. WAN counters cover the whole interface. Missing tunnel data appears as unavailable.

The option defaults to off. Enabling it lets local processes query Xray's statistics service on `127.0.0.1:19095`. Leave it off if local processes are untrusted or the port is in use. The setting takes effect on the next connection.

## License

Copyright © 2026 Vasle contributors. Vasle is licensed under the [GNU General Public License, version 3 or later](LICENSE) (GPL-3.0-or-later). See [licensing and dependencies](docs/licensing.md).
