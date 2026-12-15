# Changelog

## v0.1.2

- Measure Real Delay with an HTTPS request through the selected test profile while the active VPN stays connected. Old ICMP results are cleared.
- Resolve server names using IPv4 and IPv6 records, with router DNS as a fallback when WAN resolution fails.
- Improve Xray startup, reconnects, monitoring and scheduled job cleanup on OpenWrt.
- Install without prompts using the pinned installer. Vasle package updates can be checked manually or scheduled independently of subscription refreshes and Xray Core.

Users on v0.1.1 need one manual upgrade. The Xray and networking tests used OpenWrt 25.12.6 x86-64 VMs with a local VLESS server. Hardware and remote VPN performance remain unverified. The older IPK builds are experimental.

## v0.1.1

- Lower the installer storage threshold to 33 MiB. Fresh installs may need more space for dependencies.
- Install the GeoIP database alongside Xray Core, including when Xray is already present.
- Route LAN DNS through Xray. Strict mode sends all intercepted port 53 queries through the proxy to 1.1.1.1. Normal mode uses that resolver for private destinations and preserves ordinary routing for public resolvers. Local names may stop resolving.
- Keep LuCI menus above the Vasle heading and improve subscription validation, refresh feedback and server filtering.
- Add Persian localization, optional tunnel counters and CLI backup recovery.

## v0.1.0

- Added optional router traffic routing, LAN protection, tunnel monitoring and fallback recovery.
- Moved online subscription updates to a cancellable background job and preserved active connections when a feed removes the selected server.
- Added a version-pinned installer preview, TypeScript frontend checks and release history checks.

- Rebranded the LuCI view/menu, RPC/ACL namespace, UCI/data paths, package name, and CLI to Vasle.
- Added validated legacy profile/preference migration, generated Xray configuration and supervised service, namespaced nftables/policy routing helper, and a root installer/package recipe.
- Added host regression coverage for migration, service lifecycle, firewall helper behavior, subscription scheduling, installer validation, and provider transitions.
- Added CI, release/security documentation, and compatibility/recovery status.
- Vasle/Xray software updates, validated restore/repair, package signing and end-to-end installation testing remain incomplete. See [README.md](README.md) and [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).
