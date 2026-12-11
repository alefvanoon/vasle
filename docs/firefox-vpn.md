# Optional Firefox VPN integration

The existing application contains an optional adapter for the independent [Arman VPN client](https://github.com/armanlife/arman-vpn-client), an unofficial client that uses a Firefox Account. It is not a Mozilla product. Vasle does not bundle or install its core, and this integration has not been validated as a clean OpenWrt installation.

## What the upstream OpenWrt guide describes

The upstream project provides a separate Go `arman-vpn-core` with an OpenWrt init-script example. The local proxy interface supports SOCKS5 and HTTP; its guide documents a local proxy port and a web management/API port. Account sign-in and country/server selection are provided by the core. The guide lists x86_64, aarch64, and 32-bit ARM Cortex-A5-or-newer targets, with RAM and storage requirements. Those are upstream claims and are not Vasle compatibility claims.

The upstream limitations document TCP forwarding on a short port list and UDP on a restricted list/range. It must not be presented as arbitrary UDP tunnel support.

The upstream OpenWrt setup instructions tell users to bind its dashboard and proxy to every router interface and use plain HTTP. Vasle must never do this automatically. A local API token is security-sensitive; upstream documentation says it is stored with user data and can bypass dashboard login. Vasle has not independently verified token storage, API authorization, release artifact integrity, or router-version compatibility.

## Vasle policy

- Keep this provider optional; core Xray management must work without it.
- Do not download or install upstream binaries unless artifact integrity, target compatibility, and ownership are verified.
- Do not expose the upstream panel or proxy to LAN/WAN automatically.
- Do not copy upstream account, token, or API data into source, logs, backups intended for sharing, or support requests.
- Preserve upstream notices and review license compatibility before copying any upstream source. The upstream repository currently declares GPL-3.0; Vasle has not copied its core.

## Sources

- [Arman VPN client repository](https://github.com/armanlife/arman-vpn-client)
- [Arman VPN OpenWrt guide](https://github.com/armanlife/arman-vpn-client/blob/main/docs/OPENWRT.md)
