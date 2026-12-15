# Installation status

The installer detects the OpenWrt version, target, package manager and architecture. It selects a manifest by release and package manager. The package requires both `xray-core` and `v2ray-geoip` from matching router feeds. Xray reads `geoip.dat` to validate Vasle’s default `geoip:private` routing rule. The original v0.1.0 release omitted the GeoIP dependency. Users staying on v0.1.0 can add it with `apk update && apk add v2ray-geoip` or `opkg update && opkg install v2ray-geoip`. For offline upgrades, install missing dependencies before staging the upgrade.

The [README install script](../README.md#install-script) targets `alefvanoon/vasle`. To preview the local checkout on an isolated OpenWrt test system, run the following command.

```sh
VASLE_REPOSITORY=alefvanoon/vasle sh install.sh --version 0.1.1 --dry-run
```

A successful preview only checks local prerequisites. The installer backs up Vasle and legacy settings before package installation and restores them on a detected package-manager failure. On a signal during installation it attempts the same settings restore and retains the backup, but cannot guarantee recovery of package-manager state or a power loss that prevents the shell trap from running.

The intended post-release path is: install a published compatible release, open LuCI → Services → Vasle, add a server or subscription, select a server, and explicitly connect. Traffic interception remains off until a valid server is selected and started. Package install does not enable boot links; connect-on-boot is a separate user setting. Verify the [compatibility matrix](compatibility.md) before installation.

## Version-pinned and manual installation

Verify the installer checksum through a trusted channel. The script pins the SHA-256 digests of the publisher keys. On opkg, usign verifies the signed manifest containing the IPK digest. An optional local `VASLE_USIGN_PUBLIC_KEY` must match the pin. On APK, the installer verifies the package with only the pinned publisher key, then adds a temporary copy of the router’s feed keys for dependency resolution. It does not change the system keyring. APK manifest signatures are supplied for independent verification. The APK installer relies on the native package signature.

New manifests require at least 33 MiB of free writable storage and 96 MiB of available RAM. A fresh installation may need more space for Xray, GeoIP and other dependencies. See [release assumptions](releasing.md#installer-metadata).

The version argument omits the tag prefix. The installer converts `--version 0.1.1` to the GitHub release path `releases/download/v0.1.1/`. A router with an older development build labeled `1.0.0-rc.1` may treat this package as a downgrade. Use a clean test system until that migration is verified.

There is no supported manual `.apk` or `.ipk` install path yet. Do not install an unsigned development package or bypass the router package manager's trust checks. The installer and package lifecycle need matching OpenWrt build and integration evidence before either path can be published as supported.
