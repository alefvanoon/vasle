# Changelog

This file records public Vasle releases. No Vasle release has been published.

## v0.1.0 (unreleased)

- Added optional router traffic routing, LAN protection, tunnel monitoring and fallback recovery.
- Moved online subscription updates to a cancellable background job and preserved active connections when a feed removes the selected server.
- Added a version-pinned installer preview, TypeScript frontend checks and release history checks.

- Rebranded the LuCI view/menu, RPC/ACL namespace, UCI/data paths, package name, and CLI to Vasle.
- Added validated legacy profile/preference migration, generated Xray configuration and supervised service, namespaced nftables/policy routing helper, and a root installer/package recipe.
- Added host regression coverage for migration, service lifecycle, firewall helper behavior, subscription scheduling, installer validation, and provider transitions.
- Added CI, release/security documentation, and compatibility/recovery status.
- Vasle/Xray software updates, validated restore/repair, package signing and end-to-end installation testing remain incomplete. See [README.md](README.md) and [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).
