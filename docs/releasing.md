# Release process

Vasle is a release candidate. The [release checklist](../RELEASE_CHECKLIST.md) records the remaining gates for public distribution, including repository history, licensing, publisher trust, and isolated runtime testing.

## Installer metadata

Add one whitespace-separated row to `package/release-targets.txt` per tested device profile. Record the exact OpenWrt release, target/subtarget, package architecture, minimum writable KiB and minimum available RAM in KiB. Only use measured limits. The list starts empty. Development builds still produce packages, while drafts require at least one profile per matrix entry.

The workflow generates a manifest and checksum for each matching row. Before publication, sign each opkg manifest with the approved usign key and attach its detached `.txt.sig` file. APK packages must be signed for the router's trusted keyring before generating checksums and manifests.

## Development builds

Run **OpenWrt packages** manually on the intended commit. With **Create a GitHub draft release** disabled, the workflow uploads development packages and SHA-256 files as GitHub Actions artifacts.

| OpenWrt SDK | Package | Status |
| --- | --- | --- |
| [25.12.6](https://downloads.openwrt.org/releases/25.12.6/targets/x86/64/) | APK | Current target |
| [24.10.8](https://downloads.openwrt.org/releases/24.10.8/targets/x86/64/) | IPK | Legacy build candidate |
| [23.05.6](https://downloads.openwrt.org/releases/23.05.6/targets/x86/64/) | IPK | Legacy build candidate |

The workflow pins the published SDK checksum for each build. The x86/64 SDKs generate packages from the architecture-independent `PKGARCH:=all` recipe. Routers still need matching OpenWrt feeds with Xray, the required kernel modules, and the other dependencies. See the [compatibility matrix](compatibility.md) for verified runtime coverage. Older OpenWrt series and snapshots are outside this build matrix.

## Draft releases

After the owner approves a clean repository and the release checklist, configure required reviewers for the GitHub `release` environment and set the repository variable `VASLE_DRAFT_RELEASE_ENABLED` to `true`. Dispatch the workflow on an existing tag named `v` followed by the contents of `VERSION`, and select **Create a GitHub draft release**. All matrix builds must succeed. The workflow verifies the downloaded checksums and creates a draft prerelease with the build assets.

Before making a release public, verify the target packages in isolated OpenWrt environments and sign the distribution with the approved publisher keys. Checksums cover artifact integrity. Router-side publisher authentication and the signed metadata required by `install.sh` remain separate release gates.
