# OpenWrt VPN Manager

Lightweight LuCI controls for the router's existing Xray transparent proxy. The package targets the inspected OpenWrt 24.10.1 installation on an aarch64 Cortex-A53 router and keeps Xray's DNS, inbounds, routing, firewall4 configuration, and existing init scripts in place.

## Build and install

Build an architecture-independent IPK:

```sh
sh scripts/build-ipk.sh
```

Install to the configured router (SSH will prompt for the router password):

```sh
sh scripts/install-router.sh
```

Open **LuCI → Services → VPN Manager**. Uninstall the UI while retaining its config and data with `sh scripts/uninstall-router.sh`. Set `PURGE=1` only when you also want to remove `/etc/vpn-manager` and the UCI settings.

## Features

- LuCI overview with provider, service, selected-server, uptime, WAN counters, optional public IP, and start/stop/restart controls.
- VLESS and VMess link parsing, Base64 subscription feeds, local server profiles, duplicate filtering, favorites, server search/sort, and latency checks.
- Xray DNS controls for preserving the current configuration or choosing UDP, TCP, DoH, direct/local TCP and DoH, or direct/local DoQ, with IPv4/IPv6 query strategy settings.
- Ordered Xray routing rules by domain, IP/CIDR/GeoIP, port, and network, targeting outbounds already present in the router's Xray config.
- Optional background subscription refresh through cron (hourly, every 3/6/12 hours, or daily); disabled by default and limited to saved HTTPS URLs.
- Xray outbound generation is validated with `xray run -test` before replacement. The last working config is backed up; restart failure restores it.
- DNS and routing edits are stored in the manager's private data file, merged with a captured copy of the router's existing Xray DNS/routing settings, and validated before application. Protected DNS interception and private-network bypass rules remain ahead of custom rules.
- Diagnostics include DNS/service checks, an explicit internet check, and redacted Xray/transparent-proxy/Arman logs.
- Optional Arman VPN local API adapter. The core is not installed by this package. If installed and configured, its loopback SOCKS listener is used as an Xray outbound while the existing transparent-proxy rules carry LAN traffic.
- Public IP lookup is off by default and requires an explicit opt-in in Settings.

## Safety and rollback

The inspection created `backups/router-prechange-20261210.tar.gz` locally and `/root/vpn-manager-backups/router-prechange-20261210.tar.gz` on the router. Restore those original network/Xray files with:

```sh
sh scripts/rollback-router.sh
```

The rollback script validates the restored Xray config and does not start or enable services. The package install does not switch providers, start `transparent_proxy`, enable its boot startup, install Arman VPN, or reboot. Provider changes and server connections are explicit LuCI actions.

## Current limitations

- Latency checks use ICMP ping; servers that block ping can appear unavailable even when their proxy port works.
- Arman VPN integration could not be exercised on this router because its core is not installed. Account sign-in and location APIs are available only when that optional core is separately installed and running.
- Public IP lookup and the internet connectivity test contact their named external endpoints only when the user explicitly enables/runs them.
- Firefox VPN's location API selects countries (including fastest/recommended); individual city/server pinning is not exposed by the core adapter.
- DNS-over-TLS is not exposed by Xray's built-in DNS configuration. Direct/local DNS modes bypass Xray routing and use the router's WAN path.

## Validation

Run the local parser/profile checks with `node --test tests/profile.test.js`. The router-side rpcd Ucode module must be syntax-checked with the router's installed `ucode` runtime. Use `ubus call luci.vpn_manager status '{}'` and `getData` for read-only smoke checks. Do not test provider switching on a live router without a separately approved maintenance window.

### Router smoke test (2026-12-10, package 0.1.6)

- IPK installed and registered with `opkg`; existing `/etc/config/vpn_manager` and `/etc/vpn-manager/data.json` were preserved as conffiles during upgrade.
- Router `ucode -c` passed; `status`, `getData`, diagnostics, subscription schedule, and public-IP setting RPCs responded. Enabling the six-hour schedule added its cron entry; disabling it removed the entry and the test-created empty crontab was removed to restore the initial state.
- DNS resolution through the router's local resolver passed. The internet check returned HTTP 204.
- Existing `/etc/xray/config.json` passed `xray run -test`; the LuCI JavaScript asset returned HTTP 200.
- Xray remained running and enabled at boot; `transparent_proxy` remained stopped and disabled at boot. No VPN provider switch, reboot, or firewall/routing change was performed.
- No subscription or server was configured on the router, so live subscription refresh, server latency, and switching were not exercised. The Arman core is absent. Browser interaction was not visually tested because the browser automation host was unavailable.

Package 0.1.7 fixes the LuCI loader error by exporting the profile helper as a `baseclass` subclass, as required by the installed LuCI class loader. A regression test covers this module constructor contract.

Package 0.1.8 preserves unsaved subscription form drafts across dashboard polling and sends a valid client-generated subscription ID before saving, with a fallback if the RPC response omits the ID. Regression tests cover both behaviors.

Package 0.1.9 changes the HTTPS URL validator to syntax supported by OpenWrt Ucode and stops the UI from continuing to refresh when the save RPC returns a ubus error.

Package 0.1.10 removes the unsupported `\s` shorthand from the Ucode URL validator. Its space exclusion uses literal space syntax; tabs and control characters are still rejected separately.

Package 0.1.11 names temporary Xray candidate configs with a `.json` suffix so Xray can infer and validate their format before applying a server change.

Package 0.1.12 adds VMess HTTPUpgrade transport parsing and emits `httpupgradeSettings` for Xray. The same transport is available in manual server profiles.

On the router's saved subscription, package 0.1.12 parsed 27 VLESS and 6 VMess entries with no invalid or duplicate records. `xray run -test` accepted all six generated VMess configs; refreshing the subscription stored 33 servers total.

Package 0.1.13 resolves domain-based Xray endpoints through the router's WAN bootstrap DNS servers before generating an outbound. This avoids a DNS loop when dnsmasq forwards to an HTTPS DNS proxy that itself uses Xray SOCKS. TLS and REALITY server names remain the original profile hostnames.

Package 0.1.14 adds Xray DNS transport/query-strategy controls and ordered outbound routing rules. Changes are validated with `xray run -test`; when Xray is running, applying settings restarts it and the LuCI page asks for confirmation first. The default “current” DNS and routing options preserve the captured router configuration.

Package 0.1.15 adds Xray's local TCP, DoH, and DoQ DNS modes. These local modes bypass Xray routing and use the direct WAN path.

Package 0.1.16 fixes LuCI dropdown selection by omitting false `selected` attributes, so DNS and other select controls retain the chosen value correctly.

Package 0.1.17 keeps the DNS server textarea enabled for custom DNS modes; the disabled attribute is present only for “Keep current Xray DNS servers.”

Package 0.1.18 submits the live DNS transport, server list, query strategy, and routing strategy controls rather than relying on a possibly stale form draft.

Package 0.1.19 serves the view at a versioned LuCI module path to bypass stale browser-cached view code after upgrades.

Package 0.1.20 keeps the router's existing routing rules byte-for-byte when no custom rules or domain-strategy override is selected, so DNS-only changes do not reorder the live routing policy.

Package 0.1.21 fixes saving custom DoH DNS settings on the router's Ucode runtime by declaring the shared subscription-URL validator before the DoH validator that calls it.

Package 0.1.21 passed all 17 Node tests and a router-side Ucode regression check. It was installed on the router; the requested DoH endpoint was saved, `xray run -test` reported `Configuration OK`, and a local DNS lookup succeeded after Xray restarted. The existing transparent-proxy nftables table and policy routes remained active.

Package 0.1.22 adds a list of the effective Xray routing rules and domain strategy to the DNS/routing settings page. The backend returns only routing match fields and targets; the editor's custom rules remain separate.

Package 0.1.23 serves both the LuCI view and its stylesheet from versioned paths so browsers load the active-rules layout after an upgrade.

Package 0.1.24 allows editing non-protected existing Xray routing rules in place through a persistent validated override. Xray candidate validation and rollback apply; DNS interception and private-network bypass rules remain protected. Rule overrides survive DNS changes and server switches.

Package 0.1.25 applies an edited existing rule in its original position when no VPN Manager custom rules are present, avoiding an unrelated reorder of the router's routing table.
