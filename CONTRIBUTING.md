# Contributing

Vasle is under active development and does not yet have a stable release or approved open-source license. Use the issue forms for sanitized bug reports and proposals. Prepare code changes locally while the project confirms licensing and contribution terms. See [SECURITY.md](SECURITY.md) for private reporting.

## Before making a change

- Read [AGENTS.md](AGENTS.md), [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md), and [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).
- Keep changes focused and use OpenWrt-native components where they fit.
- Do not depend on one developer's router files, services, IP addresses, subscription provider, or local paths.
- Do not access or modify a production router for testing.
- Do not add credentials, live subscription URLs, router backups, private keys, or unredacted logs.

## Verify changes

Edit RPC code under `backend/`. Run `npm run build:rpc` and commit the regenerated `root/usr/share/rpcd/ucode/luci.vasle.uc` alongside the source. These files share one Ucode scope in the order listed in `tools/build-rpc.mts`. Define helpers before their callers. Both rpcd and the subscription worker use the assembled file. Run `npm run build` when changing LuCI too.

Run the checks relevant to your change. The current baseline includes:

```sh
npm ci --ignore-scripts
npm run check:frontend
node --experimental-strip-types --test tests/*.test.mts
node --check htdocs/luci-static/resources/view/vasle.js
node --check htdocs/luci-static/resources/vasle/profile.js
for file in install.sh root/usr/bin/vasle root/usr/libexec/vasle/* root/etc/init.d/vasle*; do sh -n "$file"; done
```

These host checks do not substitute for matching OpenWrt SDK and isolated-image tests. State clearly what was run and what remains untested. See [development and testing](docs/development.md).

## Pull requests

- Describe the behavior change and the affected OpenWrt ownership/rollback path.
- Include regression tests for fixed bugs.
- Report exact test commands and results; do not mark unexecuted tests as passing.
- Avoid screenshots containing router identifiers or secrets.
- Update compatibility and release documentation only when new evidence exists.
- Do not submit a PR that includes generated packages, personal router backups, runtime profiles, or unrelated formatting churn.
