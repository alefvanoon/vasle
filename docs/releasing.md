# Release process

The package revision starts at 1. Keep the README checksum pinned to the tag in its download URL. When updating the example, use the SHA-256 of `install.sh` from that tag and update both version arguments. Run `make check` with the referenced tag available locally. The installer test reads the tagged file directly from Git and fails if the tag is missing. The [release checklist](../RELEASE_CHECKLIST.md) records the remaining gates for public distribution, including repository history, licensing, publisher trust, and isolated runtime testing.

## Signing setup

The owner keeps both private keys outside Git under `$XDG_CONFIG_HOME/vasle/release` (default `~/.config/vasle/release`). Back up this directory securely. Only public keys belong in `package/keys/`. Never paste a private key into chat, a command argument or a workflow file.

1. For a **new publisher only**, run `sh tools/release-keys.sh generate` with OpenSSL and OpenWrt usign available. Vasle already has keys. Generation refuses to overwrite an existing directory. For rotation update the checked-in public keys and installer pins together. Update the README checksum when switching to the new tag.
2. In GitHub Settings → Environments, create `release`. Restrict deployments to protected release tags matching `v*` and configure a trusted reviewer. Protect tag creation and review the exact workflow and code before approving a deployment.
3. From the project root, authenticate GitHub CLI with `gh auth login`, then run `sh tools/release-keys.sh upload` as the key owner. This compares the public keys, uploads `VASLE_USIGN_PRIVATE_KEY` and `VASLE_APK_PRIVATE_KEY` to the release environment over stdin, and sets the repository variable `VASLE_DRAFT_RELEASE_ENABLED=true`. It replaces existing secrets with those names. Check with `gh secret list --env release --repo alefvanoon/vasle`.
4. Run `make check` and a development build before tagging. For an offline test with disposable keys, put SDK apk and usign on PATH and run `sh tests/sign-release.sh /path/to/vasle.apk`. This uses a real APK and synthetic IPK metadata.

## Installer metadata

Each row of `package/release-targets.txt` identifies an exact OpenWrt version, package manager, minimum free writable KiB and minimum available RAM in KiB. There is one manifest per release and manager. The signing step rejects APKs without `noarch` and IPKs without `Architecture: all`. The router still needs compatible dependency feeds.

The installer checks for **33 MiB of free writable storage** (33,792 KiB) and **96 MiB of available RAM** (98,304 KiB). These are provisional thresholds. The measured x86_64 Xray build alone takes about 31 MiB and Vasle takes about 245 KiB. A fresh installation may need more than 33 MiB once GeoIP, other dependencies and settings are included. The RAM estimate covers the compressed Xray package, temporary indexes, installation and startup. Measure peak usage on each target before claiming support.

## Development builds

Run **OpenWrt packages** manually on the intended commit. With **Create a GitHub draft release** disabled, the workflow uploads development packages and SHA-256 files as GitHub Actions artifacts.

| OpenWrt SDK | Package | Status |
| --- | --- | --- |
| [25.12.6](https://downloads.openwrt.org/releases/25.12.6/targets/x86/64/) | APK | Current target |
| [24.10.8](https://downloads.openwrt.org/releases/24.10.8/targets/x86/64/) | IPK | Legacy build candidate |
| [23.05.6](https://downloads.openwrt.org/releases/23.05.6/targets/x86/64/) | IPK | Legacy build candidate |

The workflow pins the published SDK checksum for each build. The x86/64 SDKs generate packages from the architecture-independent `PKGARCH:=all` recipe. Routers still need matching OpenWrt feeds with Xray, the required kernel modules, and the other dependencies. See the [compatibility matrix](compatibility.md) for verified runtime coverage. Older OpenWrt series and snapshots are outside this build matrix.

## Draft releases

Pushing a tag matching `v*` triggers the workflow. The tag must match `v` followed by the contents of `VERSION`. Manual draft dispatch on that tag is also supported. To retry with a corrected workflow on `main`, dispatch the draft build from `main` with the same VERSION. The workflow checks that the tag is an ancestor and build inputs match, then checks out the exact tagged commit for the release jobs. All matrix builds must succeed. Build jobs never receive publisher credentials.

A fresh runner uses tools from a checksum-pinned OpenWrt SDK. It replaces the temporary SDK signature on the APK, strictly verifies the publisher signature and regenerates manifests from the final package bytes. It signs every manifest and SHA256SUMS with usign and verifies the results. Only the signing step receives private keys. The release includes the installer, public keys, packages, manifests, checksums and signatures. Development artifacts are unsigned with respect to the publisher.

The workflow creates a draft prerelease. Verify the signed assets and a clean installation before publishing manually. Use an explicit installer version for prereleases.

## History checks

Draft builds require a full checkout. Run `sh tools/check-history.sh` to check reachable commits for restricted paths. This reads Git metadata only. After that gate passes, the workflow runs Gitleaks across all fetched refs with redaction enabled. A clean working tree alone cannot clear these checks. Review the license and complete the release checklist separately.

## Offline APK hook verification

Run `sh tools/openwrt-smoke.sh IMAGE.gz APK_DIRECTORY /absolute/path/to/sdk/apk` with the pinned x86-64 image and offline packages. The third argument enables two disposable APK builds. The guest trusts the temporary public key for these transactions only. The test verifies an edited UCI setting after upgrade, removal of an enabled service link, package script errors and subsequent reboot checks. The APKs use the project install recipe and hooks without SDK dependency metadata or default wrappers. They must never be published. Release builds and IPKs still need their own transaction checks.
