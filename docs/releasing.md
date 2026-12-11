# Release process

## Current state

Vasle is not ready for a public release. The repository has a host CI workflow, but no release workflow, no verified OpenWrt target matrix, no package artifacts, no publisher identity, no license grant, and no configured signing keys. Do not tag or publish a release from this checkout.

The current release checklist is authoritative. A successful host test or package build alone is not enough to claim OpenWrt support. In particular, this checkout has not been built with an OpenWrt SDK or installed and tested on an isolated OpenWrt image. Its local Git history also contains a router backup, so publishing the current repository history would expose data that is deliberately excluded from the current source snapshot. History remediation requires owner approval.

## Required before release automation

The repository owner must first establish and verify:

1. A clean public repository identity and an owner-approved plan for private historical data.
2. Rights ownership, a compatible license, and required third-party notices.
3. An exact supported OpenWrt release, SDK, target, package manager, architecture, and Xray dependency for each claimed build.
4. OpenWrt package builds and isolated install, upgrade, remove, and network tests for each claimed target.
5. A publisher signing key and a trusted provisioning path for routers. SHA-256 checksums alone do not authenticate the publisher. `opkg` manifests require a trusted `usign` key; APK package authenticity depends on a trusted APK keyring.
6. Working and independently tested Vasle/Xray updater, restore, rollback, and recovery behavior, or a formally reduced product scope reflected in the UI and documentation.
7. Release artifact names and manifest schema matching `install.sh`, plus CI that builds those exact artifacts and verifies signatures and checksums.

Until these inputs exist, adding a workflow that uploads or signs nominal artifacts would imply support and trust configuration that have not been established. CI must remain non-publishing and least-privileged.

## Release commands after the gate is cleared

After the owner configures the repository, signs off the checklist, and explicitly authorizes publication, the project version is read from `VERSION`. Run the complete checks and build against the matching OpenWrt buildroot:

```sh
make check
make package OPENWRT_BUILDROOT=/path/to/the/matching/openwrt-buildroot
```

Then verify the exact package set and target-specific signed release manifests using the configured release process. Only after those checks pass should the authorized maintainer create and push a release tag. The tag and branch names, signing key, repository owner, and actual artifact set must come from the configured publisher; this document intentionally does not invent them.

The install command becomes usable only after the repository owner and release source are configured and a compatible signed release is published:

```sh
wget -O /tmp/vasle-install.sh https://raw.githubusercontent.com/<OWNER>/vasle/main/install.sh && sh /tmp/vasle-install.sh
```

The `<OWNER>` placeholder is not a real repository identity. Do not run this command as an installation method until the compatibility matrix, release metadata, and trust bootstrap are complete.
