# Architecture status

This document describes what is present in the development checkout and which integration work is still required. It does not declare a supported release.

## Current implementation

The LuCI view and rpcd Ucode object use Vasle names (`view/vasle`, `luci.vasle`). Profile parsing supports VLESS and VMess. The RPC methods manage subscriptions, server selection, DNS/routing edits, diagnostics, service actions, and the optional Firefox VPN adapter using `/etc/config/vasle` and `/etc/vasle/data.json`.

When a server is selected and the user starts Xray, the backend generates `/etc/vasle/xray.json` with a transparent inbound and selected outbound, validates a staged config with `xray run -test`, then applies it with a last-good copy. `vasle-xray` supervises the package-managed Xray binary without replacing it. The network helper requires the runner's protected readiness marker and config digest, then manages a dedicated `inet vasle` table and conflict-checked policy state. Stop/crash paths attempt network cleanup before clearing readiness. End-to-end Xray forwarding and firewall behavior still need isolated verification.

Provider changes capture the previous configuration and service state before activation. Vasle verifies the new routing, saves the provider and start time together, then synchronizes startup services. Recovery first verifies that interception has stopped. If recovery fails, the RPC reports the failure. An explicit disconnect never restarts the previous provider to undo a settings error. The Ucode regression harness exercises this control flow with simulated service dependencies.

Vasle does not read or overwrite `/etc/xray/config.json`, stop an external `xray` service, or use an external `transparent_proxy` service. The package dependency supplies Xray Core; the two managed services use their own generated config and namespace. A migration helper imports validated legacy VPN Manager profile data and known UCI preferences while retaining the legacy source and recording a private snapshot. It does not import an external Xray config or activate interception.

## Intended ownership model

One authenticated `luci.vasle` rpcd/Ucode implementation is the authority for mutations. LuCI and the `vasle` CLI call the same ubus methods. Current RPC callbacks are synchronous and can block rpcd during network fetches or Xray restarts; long-running updates and restore operations need a worker and durable status before implementation.

Vasle should own only its configuration, generated Xray configuration, service, firewall table/chains, policy-routing identifiers, scheduled jobs, and backups. It must not flush global firewall state, overwrite package-managed binaries, or silently adopt another proxy service. Traffic interception should remain disabled until a valid configuration is selected and the user enables it.

## Data migration

Migration from legacy UCI and private data files is versioned and designed to be idempotent. It snapshots source data, validates copied records, preserves server/subscription IDs and selected settings, and leaves the source untouched. Host tests use mocked UCI and jsonfilter commands; migration behavior on OpenWrt and package upgrade hooks remains unverified. It does not turn on the proxy or rewrite external Xray/network configuration.
