# Installation status

A root `install.sh` now detects OpenWrt, release, target, package manager, package architecture, storage, and available memory. It downloads a target-specific release manifest and package over certificate-verified HTTPS with finite timeouts, checks the package hash, refreshes the configured package indexes, and requires a pre-provisioned `usign` key for `opkg` releases. APK installs rely on the router's configured APK keyring; the project does not yet provision or pin a Vasle signing key, so a clean-router APK trust path is not ready. It installs through the router's configured package feed so Xray and kernel dependencies are resolved by the package manager. It refuses to invent a repository owner or accept unsigned `opkg` metadata.

There is not yet a published compatible release or signing key. Therefore the example command currently fails closed because its release source is unconfigured; do not treat it as an installable release instruction. No target has a verified package build or install test. The installer backs up Vasle and legacy settings before package installation and restores them on a detected package-manager failure. On a signal during installation it attempts the same settings restore and retains the backup, but cannot guarantee recovery of package-manager state or a power loss that prevents the shell trap from running.

The intended post-release path is: install a published compatible release, open LuCI → Services → Vasle, add a server or subscription, select a server, and explicitly connect. Traffic interception remains off until a valid server is selected and started. Package install does not enable boot links; connect-on-boot is a separate user setting. Verify the [compatibility matrix](compatibility.md) before installation.

## Version-pinned and manual installation

After a publisher configures and signs a release, a reproducible install can pin a version with `sh /tmp/vasle-install.sh --version 1.0.0 --yes` after downloading the root installer from that release's confirmed repository. The command is not usable with the current `OWNER` placeholder or without release metadata/signing configuration.

There is no supported manual `.apk` or `.ipk` install path yet. Do not install an unsigned development package or bypass the router package manager's trust checks. The installer and package lifecycle need matching OpenWrt build and integration evidence before either path can be published as supported.
