# OpenWrt VPN Manager design

## Intent

Provide an authenticated LuCI application for managing the router's existing Xray transparent-proxy setup, subscriptions, provider selection, and diagnostics. Keep the existing Xray configuration as the source of truth for all routing and DNS behavior outside the selected proxy outbound.

## Goals

- Support OpenWrt 24.10.1, LuCI, nftables/firewall4, `opkg`, and the router's aarch64 Cortex-A53 target.
- Parse VLESS and VMess links and Base64 subscription feeds; retain server identity and user preferences across updates.
- Validate an Xray candidate with `xray run -test` before replacing the active config; retain and restore a private backup on restart failure.
- Expose only named RPC methods through LuCI/rpcd ACLs; never pass user strings to a shell command.
- Show service state and redacted logs; keep third-party public-IP checks opt-in.
- Support a Firefox VPN adapter when Arman VPN core is installed, using its loopback API and local token without returning the token to the browser.

## Constraints and anti-goals

- Router is a Xiaomi Mi Router AX3000T, OpenWrt 24.10.1, `aarch64_cortex-a53`, 256 MB RAM, about 42 MB free overlay. Keep the LuCI package small and architecture independent.
- `/etc/init.d/xray` is enabled and running. `/etc/init.d/transparent_proxy` is currently disabled. Its existing script owns `inet xray`, policy rule `fwmark 1 table 100`, and the local route; preserve the script and manage it idempotently.
- Current Xray config validates; its VLESS outbound uses gRPC/REALITY, with `transparent`, SOCKS, and HTTP inbounds. Preserve all unrelated config fields.
- Do not enable transparent routing, switch providers, install Arman core, or reboot during development without the user's approval.
- No external JS/CSS assets, heavy frontend framework, firmware changes, or replacement of the existing routing architecture.

## Approaches

1. Replace the router's networking stack with a new tunnel manager: rejected because it would discard working Xray/firewall behavior and increase outage risk.
2. LuCI/rpcd control plane around the existing scripts, with Xray config edits confined to the selected outbound: chosen because it follows the observed architecture and minimizes network changes.
3. Use Arman VPN's own web panel as the unified UI: rejected because it is a separate dashboard and its server build only provides a SOCKS/HTTP proxy.

## Architecture calls

- LuCI JS view calls a small allowlisted rpcd ucode object; ACLs grant only its named methods.
- UCI stores provider/autostart preferences. A mode-0600 JSON file stores subscriptions and server metadata.
- Ucode performs parsing, validation, atomic file writes, status checks, and fixed service operations. The browser never supplies shell commands or receives credentials.
- Arman VPN remains optional. When detected, the backend reads its local API token and proxies only status/control data over loopback; an Xray SOCKS outbound can carry LAN traffic through it using the existing TPROXY path.
- Package artifacts are built locally as an `all`-architecture IPK. Installation of the LuCI package may be tested; disruptive service/provider actions remain gated.
