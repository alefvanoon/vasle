# Vasle

**Manage Xray on OpenWrt from LuCI.** Import VLESS and VMess profiles, compare server latency, and control which traffic goes through Xray.

> **Engineering prerelease · isolated testing only.** No OpenWrt target is verified for production. A clean install starts in Direct mode. Connecting changes routing for the selected LAN.

[Compatibility](#compatibility) · [Install](#install) · [First connection](#first-connection) · [CLI and recovery](#cli-and-recovery) · [Documentation](#documentation)

![Vasle Overview showing connection controls, startup preference, server latency and routing status](docs/overview.png)

*Overview rendered in Firefox with simulated LuCI services and sample data. Styling varies by LuCI theme.*

## Features

- **Servers** — Add profiles manually or import a subscription. Filter by subscription, favorite, or transport and measure Real Delay for one profile or all visible profiles.
- **Subscriptions** — Schedule refreshes or run them on demand. Reopen LuCI to follow progress. Cancelling keeps imports that already finished.
- **Routing** — Manage TCP and UDP traffic for one LAN. Vasle validates its Xray configuration before activation and manages its own service, nftables rules, and policy routes.
- **Recovery** — Opt into health checks, automatic restart, and a fallback server you choose.
- **Traffic counters** — Compare interface-wide WAN totals with optional Xray upload and download counters.
- **Language** — Use LuCI translations with a built-in Persian fallback and English for untranslated labels.

## Real Delay

On **Servers**, choose **Test** for one profile or **Test visible servers** for the filtered list. **Connect to fastest visible server** runs fresh tests and selects the lowest successful time. Ordinary tests leave the active profile unchanged.

Vasle starts a temporary Xray process for each profile, one at a time. The value in milliseconds covers a fresh HTTPS request through that profile to `https://connectivitycheck.gstatic.com/generate_204`, including the proxy and TLS handshakes. It excludes server address lookup and Xray startup. Only HTTP 204 within four seconds counts as success. A blocked test endpoint can make a working profile appear unavailable.

Tests require loopback port 19096. You can keep the VPN connected even when Vasle proxies router traffic. The temporary Xray uses the existing `vasle-xray` group exemption. If Vasle cannot verify isolation, the test stops without switching profiles. Older ICMP measurements are discarded.

## Compatibility

| OpenWrt | Package manager | Evidence |
| --- | --- | --- |
| 25.12.6 | APK | Primary test target. Offline x86-64 VM tests and a separate Filogic ARM64 development build and smoke checks. |
| 24.10.8 and 23.05.6 | opkg (IPK) | Experimental build definitions only. Unsupported. |

See the [compatibility matrix](docs/compatibility.md) for what each test covered. The `luci-app-vasle` package is architecture-independent, but Xray Core and the TProxy and FIB kernel modules must match the target. Vasle also requires LuCI, rpcd, firewall4/nftables and the GeoIP database. Package revision 0.1.1-r1 adds `v2ray-geoip` as a dependency. See the [package recipe](package/luci-app-vasle/Makefile) for all dependencies.

## Install

### Install script

Run this command as root over SSH on an isolated OpenWrt system. It verifies the installer and installs Vasle v0.1.1 without prompting.

```sh
(
  installer=$(mktemp /tmp/vasle-install.XXXXXX) || exit 1
  trap 'rm -f "$installer"' EXIT
  wget -O "$installer" https://raw.githubusercontent.com/alefvanoon/vasle/1e595501c1b0f0a482381eab80a1ee6ebb8751d4/install.sh &&
  echo "b1d493bbee24e4aef8cd6939b4b01c75b193cefd0bb480509ec929e49887c1a4  $installer" | sha256sum -c - &&
  sh "$installer" --version 0.1.1
)
```

The installer checks compatibility, available storage and memory, [package authenticity](docs/installation.md) and dependencies. If a check fails, it stops and explains why. Your router needs compatible trusted feeds for missing dependencies, including Xray Core and GeoIP.

After installation, open **LuCI → Services → Vasle** and follow [First connection](#first-connection).

### Development build

For isolated testing, link the package into a matching OpenWrt SDK with the required feeds configured. Run from the checkout root with an absolute SDK path.

```sh
SDK=/path/to/openwrt-sdk
ln -s "$PWD/package/luci-app-vasle" "$SDK/package/luci-app-vasle"
make package OPENWRT_BUILDROOT="$SDK"
```

## First connection

1. Open **LuCI → Services → Vasle**. Leave automatic startup disabled while testing.
2. In **Subscriptions**, choose **Add subscription and import feed** after entering a test feed. For a single profile, use **Xray Servers → Add manual server** instead.
3. In **Xray Servers**, click **Connect** beside the desired profile when ready to route LAN traffic. For an already selected profile, use **Overview → Connect Xray**.
4. Check **Xray service** and **Transparent proxy** on **Overview**. Verify egress and DNS separately from an isolated LAN client. The router’s status alone cannot confirm the client path.
5. Choose **Overview → Disconnect** to return to direct traffic and release any session kill switch.

### Routing and DNS defaults

Router-originated traffic bypasses Xray by default. **Settings → Router traffic** lets you opt in to routing eligible router TCP and UDP traffic.

While disconnected, open **Settings → LAN protection and recovery** for strict LAN DNS, the session kill switch, and monitoring. In this checkout, LAN DNS on TCP and UDP port 53 enters Xray in both modes.

- **Strict DNS off** lets public DNS follow normal routing. Queries to private resolver addresses, including most routers, go to 1.1.1.1 through the proxy.
- **Strict DNS on** sends all intercepted queries to 1.1.1.1 through Xray and blocks direct fallback.

Local names may stop resolving in either mode. The **original v0.1.0 release** bypasses DNS by default and blocks queries to the router and private resolvers in strict mode. Read the [networking guide](docs/networking.md) before relying on these settings.

### Tunnel counters

While disconnected, enable **Settings → Tunnel traffic** for the next connection. Totals include health probes and reset when Xray restarts. Missing data appears as unavailable. Leave this option off if local processes are untrusted or port `127.0.0.1:19095` is in use. Local processes can query Xray statistics there when enabled.

## CLI and recovery

| Command | Purpose |
| --- | --- |
| `vasle status` | Inspect current service and routing state. |
| `vasle doctor` | Run local service and DNS diagnostics. |
| `vasle backup` | Create a private backup and checksum receipt. |
| `vasle check-backup FILE` | Check archive structure without extracting it. |
| `vasle restore FILE` | Restore a trusted local backup while disconnected. Review the [restore requirements](docs/recovery.md) first. |
| `vasle uninstall` | Remove the package and preserve user data by default. |

In development builds, **Settings → Vasle package** offers manual GitHub updates, daily checks, or automatic installation when disconnected. Scheduled checks and prereleases are off by default. Users on v0.1.1 need one manual upgrade to a build with this feature. See [updates and rollback](docs/updates.md) for CLI commands and verification limits. Subscription refresh is independent. Vasle cannot update Xray Core.

## Documentation

- [Installation](docs/installation.md) · [Compatibility matrix](docs/compatibility.md) · [Release checklist](RELEASE_CHECKLIST.md)
- [Networking and DNS](docs/networking.md) · [Service ownership](docs/architecture.md) · [Optional Firefox VPN integration](docs/firefox-vpn.md)
- [Updates](docs/updates.md) · [Backup, restore, and removal](docs/recovery.md) · [Changelog](CHANGELOG.md)

## Contributing

Read the [contribution guide](CONTRIBUTING.md), [repository instructions](AGENTS.md), and [development guide](docs/development.md). Run host checks with Node.js 22.13 or later in the 22.x series and npm.

```sh
npm ci --ignore-scripts
make check
```

## Security

Report vulnerabilities privately through the [security policy](SECURITY.md). Keep subscription URLs, credentials, private keys, backups, and raw logs out of reports, commits, fixtures, and CI artifacts. Review repository history and release artifacts before [public distribution](docs/releasing.md).

## License

Copyright © 2026 Vasle contributors. Vasle is licensed under the [GNU General Public License, version 3 or later](LICENSE) (GPL-3.0-or-later). See [licensing and dependencies](docs/licensing.md).
