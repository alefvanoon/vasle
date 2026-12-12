# Vasle release checklist

**Target:** `v0.1.0`
**Current release state:** NOT READY — an unsigned focused APK was installed on the owner's OpenWrt 25.12.6 Filogic router for a limited smoke check. This does not satisfy isolated-target, networking, publication-trust, or release verification gates.
**Last reviewed:** 2026-12-12

Do not mark an item complete without evidence. Distinguish host tests from isolated OpenWrt integration and physical hardware verification. The owner authorized pushing main and the v0.1.0 tag to create a draft prerelease. Public release approval remains pending. A user-authorized installation of official OpenWrt `xray-core` 26.11.9 was performed on the user's OpenWrt 25.12.6 router. Vasle was not installed, Xray remains disabled and stopped, and no Vasle-owned network configuration was applied.

Signing keys have been generated locally. Only public keys are included in source. The owner reports that GitHub signing secrets are configured. A signed GitHub draft, real IPK verification and clean OpenWrt installation tests are pending. Host signing checks used a rebuilt noarch APK and synthetic IPKs with disposable keys.

## Active release blockers

The cleaned main and Dependabot branches passed the restricted-path check. Pull request #1 retained old references at the last check. Treat historical private material as exposed. Credential rotation and a full content scan remain unverified.
- Verify background refresh, cancellation, stale jobs and cron activation with real rpcd in an isolated OpenWrt environment.

- The source has no license or copyright statement. A provisional license recommendation is documented, but a rights holder must confirm before a license grant or public release.
- Offline OpenWrt 25.12.6 x86-64 coverage is limited to disposable fixtures. Full signed SDK builds with dependencies, real rpcd integration, LAN forwarding, WAN recovery and hardware behavior still need verification.
- The in-app Vasle/Xray software updaters, validated restore/repair, persistent operation progress, and tested rollback flows are not implemented. CLI commands report unavailable operations honestly.
- `install.sh` restores backed-up settings on a detected package-manager failure or trapped signal, but cannot repair package-manager state after power loss or a crash that prevents the shell trap from running.
- The installer warns about an existing `/etc/init.d/xray` service and does not stop it. Conflict handling and service ownership still need an OpenWrt target test.
- Functionality verification is limited to host mocks and static checks. Pinned Ucode compilation and a redacted source-tree secret scan passed locally, but the GitHub workflow has not run. ShellCheck, full SDK dependency build, package-manager lifecycle, live Ucode/rpcd APIs, procd, Xray, firewall4/nftables, DNS, IPv4/IPv6, and router-recovery behavior remain unverified.
- A focused package build using the official OpenWrt 25.12.6 Filogic SDK succeeded with `make -C package/luci-app-vasle TOPDIR="$PWD" compile V=s`. The artifact is `luci-app-vasle-1.0.0_rc1-r1.apk` for `aarch64_cortex-a53`, SHA-256 `485bf7c6ee4b808f027fe98fdc32f57bb2c8e344e971593c2f226951895ea0db`; host `apk verify --allow-untrusted` passed. SDK network fetches used a `curl` wrapper invoking `proxychains4`. This focused package build bypassed the full SDK target dependency build; it does not verify dependencies, router trust, installation, or runtime behavior. The full SDK package target attempted to build unrelated kernel modules and was stopped. No live-router changes were made.
- Xray package-only installation was verified on the live OpenWrt 25.12.6 router after the user requested it. The official feed index was authenticated with the router's existing OpenWrt 25.12 key; a local-repository APK simulation resolved Xray with already-installed `libc` and `ca-bundle`; `apk add xray-core` completed without `--allow-untrusted`. `xray version` reports 26.11.9; UCI's `enabled` option is 0, the init boot link was disabled, no Xray process is running, and the default IPv4 route remained present. This does not verify a usable Xray configuration, VPN connection, Vasle integration, proxying, DNS, firewall, or reboot behavior.

## Product and migration

- [x] Display branding and LuCI navigation use Vasle names.
- [x] Source identifiers use package `luci-app-vasle`, RPC namespace `luci.vasle`, UCI `vasle`, data under `/etc/vasle/`, and CLI `vasle`.
- [ ] Legacy VPN Manager migration is idempotent and preserves subscriptions, servers, selected server, DNS, route rules, and user settings.
- [ ] Migration is verified for complete preference/profile preservation on an OpenWrt target; host fixtures cover idempotence, validation, and source preservation.
- [ ] Migration failure leaves legacy settings intact and reports recovery status on a package install. The package hook now writes `/etc/vasle/migration-status`, and the installer reports a failed migration, but the hook has only static/host coverage.
- [ ] Optional Arman/Firefox integration is isolated and does not make Vasle depend on proprietary services.
- [ ] No user/provider credential or developer-router assumption is required for a clean install.

## Installation and packaging

- [ ] Root `install.sh` supports interactive and non-interactive use, version pinning, repair, interrupted install recovery, and actionable errors.
- [ ] Installer detects OpenWrt/version/architecture/package manager/resources and rejects unsupported systems before changing state.
- [ ] Installer uses a centralized, configurable release source and verifies metadata/artifact integrity/authenticity.
- [ ] `opkg` and `apk` flows are separately verified for declared releases.
- [ ] Standard OpenWrt package definitions build reproducibly for each declared target.
- [ ] Package dependencies, config conffiles, procd services, ACLs, menu, upgrade/remove hooks, and ownership are verified.
- [ ] Installer failure restores only Vasle-owned changes and does not interrupt management access.
- [ ] A documented manual, version-pinned install path exists.

## Xray, proxy, DNS, and network safety

- [ ] Xray is installed or safely reused according to explicit ownership rules; package-managed binaries are never overwritten.
- [ ] Clean installation generates a valid config without existing router files/services.
- [ ] Xray candidate config is validated before activation and the previous config is restored on failure.
- [ ] Vasle-owned procd services recover after boot, firewall reload, and network interface restart.
- [ ] Network status distinguishes active/inactive/transitional/unhealthy state; host tests cover ownership checks, but helper behavior on a target kernel remains unverified.
- [ ] Managed Xray shutdown refuses procd instance deletion until network cleanup succeeds; host harness covers this behavior, but the custom rc.common/procd wrapper must be tested on supported OpenWrt targets.
- [x] OpenWrt 25.12.6 x86-64 offline VM preserved startup preferences across two boots and a failed restart. Manual stop cleared the enabled flag.
- [x] The same guest installed, upgraded and removed signed fixture APKs, preserved an edited UCI setting, checked a BusyBox backup and exercised service lock contention. These packages omit SDK dependency metadata and default wrappers.
- [x] Offline x86-64 VM installed and replaced the LAN guard, retained it during network cleanup, removed it on release, and routed a loopback probe through Xray.
- [ ] Verify strict LAN DNS and the kill switch with client traffic, including DNS to private resolvers, crash, offload, rollback and explicit disconnect.
- [ ] Verify that Xray reconnects and routing activates after reboot with a valid selected server.
- [ ] TCP and UDP behavior is verified, including IPv4 and IPv6 limits.
- [ ] Firewall/PBR marks, route tables, DNS, endpoint bypass, local traffic, and loop prevention are isolated and collision-safe.
- [ ] Vasle remains disabled for traffic interception until a valid server exists and the user enables it.
- [ ] Disable, stop, uninstall, and rollback restore normal routing and DNS without changing unrelated rules.
- [ ] Fail-open/fail-closed behavior and management-access protections are documented and tested.
- [ ] No test modifies the owner's live router.

## Application and interface

- [ ] Existing server/subscription/protocol/DNS/routing/diagnostic functionality has documented regression coverage.
- [ ] LuCI offers clear loading/error/operation state and mobile-friendly controls.
- [ ] RPC methods are authenticated and least-privilege ACLs are tested.
- [ ] Existing route edits, protected rules, server switches, and DNS changes persist correctly.
- [ ] UI contains no personal provider endpoint or hardcoded credential.
- [ ] Translation scaffolding follows native LuCI conventions.

## Updates, backup, recovery, and CLI

- [ ] Vasle and Xray updates are separate from subscription refresh.
- [ ] Update checks/installs are shared across UI, CLI, installer, and updater logic.
- [ ] Stable/pre-release channels, version pinning, staged downloads, integrity/signature verification, concurrency protection, and persistent progress are implemented.
- [ ] Application updater safely updates its own package and has tested recovery behavior.
- [ ] Xray updater respects external package ownership and has tested recovery where supported.
- [ ] Automatic installation is disabled by default; update checks are configurable.
- [ ] Backup/export/import validates input and protects secrets with restrictive permissions.
- [ ] Restore, repair, rollback, disable, uninstall, and explicit purge are implemented and tested.
- [ ] CLI commands and exit codes match the documented interface and share management logic with LuCI.

## Security, privacy, and supply chain

- [x] Initial and independent final security/privacy audits are complete; scope and unresolved deployment limits are recorded below.
- [ ] SSRF, command injection, path traversal, archive extraction, race, XSS, update metadata, ACL, and credential logging risks are tested.
- [ ] TLS verification is enabled; user input and remote content are validated.
- [ ] Sensitive settings/data/backup file modes and ownership are verified.
- [ ] Repo source, packages, fixtures, CI artifacts, and release notes contain no router backup, personal subscriptions, credentials, or private Xray config.
- [ ] Git history does not expose sensitive files, or unresolved history cleanup is explicitly approved before public release.
- [ ] `SECURITY.md`, dependency policy, and license compatibility are reviewed.

## CI, documentation, compatibility, and performance

- [ ] CI checks JS/Ucode/shell syntax, tests, ACL/menu/config schemas, security scans, and package builds.
- [ ] Release workflow uses pinned actions, least privilege, checksums, and documented signing setup.
- [ ] README, installation, migration, DNS/network behavior, update/rollback, backup/uninstall, development, and release docs match implementation.
- [ ] Compatibility matrix lists only actually verified release/package-manager/architecture combinations.
- [ ] Package size, flash/storage requirement, idle RAM/CPU, background processes, and update storage are measured on documented hardware.
- [ ] Clean-install and upgrade paths are verified in isolated OpenWrt environments.
- [ ] Physical hardware verification is complete or explicitly marked blocked/unverified.

## Latest local verification

- [x] `make check` — passed **107/107 Node host tests**, JavaScript syntax, POSIX shell syntax for root scripts/init services, and tracked-file whitespace check on 2026-12-11.
- [x] Pinned Ucode compiler check — built commit `b885dd0fe1e974551fb1233ca5f3aa74d80b74d9` in `/tmp`, then compiled `luci.vasle` with `-L` and dynamic imports for OpenWrt-only `uci` and `luci.sys`; passed on 2026-12-11. This is syntax validation, not runtime API validation.
- [x] Gitleaks 8.30.1 scan of a sanitized snapshot of current tracked and untracked publishable source — passed with `--redact=100` on 2026-12-11. The snapshot excluded `backups/`, `dist/`, `local-private/`, symlinks, and Git history; it does not establish that the full local checkout or history is clean.
- [x] Focused Xray/network/UI tests — `node --test tests/vasle-xray-service.test.js tests/provider-transition.test.js tests/subscriptions-ui.test.js tests/network-service.test.js` passed **44/44** before the final runner/init change; the current full suite covers those changes.
- [ ] `ShellCheck`, full OpenWrt SDK dependency/target build, APK/opkg lifecycle across supported targets, nftables/kernel behavior, reboot, and VPN routing remain unverified or unavailable. A live-router install smoke check is recorded in DEVELOPMENT_PROGRESS.md.
- [ ] `make package` — attempted on 2026-12-11 and blocked with exit 2: no `OPENWRT_BUILDROOT` is available.
- [ ] Full SDK target build — attempted with the official OpenWrt 25.12.6 mediatek/filogic SDK. Proxychains resolved source downloads, but its all-profile configuration attempted unrelated kernel-module builds; the target build was stopped. Only the focused package recipe was built.
- [ ] GitHub CI workflow — configured but not executed from this workspace.
- [ ] No measured resource result is available. The focused APK installation was a limited smoke check, not a resource or VPN integration test.

Latest user-requested router smoke check (2026-12-11): fixed Vasle's Ucode `access()` boolean handling for Xray detection and existing config detection; built and installed `luci-app-vasle` revision `1.0.0_rc1-r6` on OpenWrt 25.12.6 / aarch64_cortex-a53. Focused package build succeeded; `node --test tests/xray-candidate.test.js tests/package-install.test.js` passed 8/8; local/staged APK SHA-256 matched. Router confirmed Xray 26.11.9 at `/usr/bin/xray`, `luci.vasle` registration and status RPC response, no running Xray, no Vasle nft table, and unchanged WAN default route. The VPN was not started; this does not verify Xray configuration activation, tunnel connectivity, or traffic routing.

Latest final host verification: `make check` exited 0 with 107/107 tests passing on 2026-12-11. The CI workflow YAML parsed successfully; the sanitized-source Gitleaks scan and whitespace checks for 53 untracked publishable files also passed. These host checks do not clear any target, history, licensing, or publisher-authentication blocker above.

## Independent review disposition

- The final network review found and prompted fixes for boot-time Xray readiness activation and active-server removal during subscription refresh/deletion. Host regression coverage was added; router behavior remains unverified.
- The final security/privacy review found no confirmed critical/high runtime vulnerability in the reviewed ACL/RPC, installer, migration, CLI, logging, and networking code. It confirmed the initial Git commit contains the router archive and historical IPK files; inspect none of them and do not publish until owner-approved history remediation.
- The final release/docs review confirmed that a public install cannot currently work: no owner, release source, target package, signing key, APK trust bootstrap, SDK build, license grant, or release workflow exists. It also prompted migration-status reporting and explicit existing-Xray service warnings.
- A later network review added durable pending-operation intent, read-only network health status, and regression tests for interrupted route/rule mutation. The previous known host-side crash window is addressed; filesystem durability and actual kernel/procd recovery remain unverified.
- An independent RPC/network reviewer prompted stronger cleanup verification before Xray shutdown, unknown-state refusal in server replacement/deletion, and a stop wrapper that does not ask procd to kill Xray after cleanup failure. These changes have host tests only.
- The installer/package reviewer found BusyBox tar normalizes hostile archive paths before `tar -t` output; restore remains disabled because a shell whitelist cannot validate the original archive names safely.
- Final independent RPC/network review confirmed the procd stop guard and retry cleanup changes by inspecting the integrated code; the PID identity check received a regression test. Final independent security review verified that fix and found no new actionable high-priority source defect; target procd/kernel behavior and its inherent check-to-signal race remain outside host-test proof.
- Independent updater review confirmed app/Xray update and rollback operations fail closed; no update RPC exists, and a safe package-manager update path still depends on trusted publisher metadata, target/ownership evidence, durable jobs, and rollback tests.
- Independent restore review confirmed `restore`/`repair` must remain disabled until a no-link/no-escape archive validation/extraction path is proven against the supported BusyBox target. No target BusyBox was available.
- Independent release automation review added `docs/releasing.md` and confirmed that a publishing workflow would currently imply unverified targets, license rights, package builds, or publisher trust. CI remains non-publishing.

## Public release gate

Latest follow-up diagnostic (2026-12-11): found prior start attempts rolled back because OpenWrt reports an unused route table as missing. Updated the owned network helper to allow that specific empty-table response, and reordered strict Ucode subscription URL helper definitions. Targeted host suite passed 32/32 and `git diff --check` passed. Built and installed APK `1.0.0_rc1-r7` (SHA-256 `cd53d093dc891a863c6533942ffa0f215808d27d3aadd73584148d0ec1a57e18`). The supplied “Main” subscription save RPC succeeded (count 1; no subscription fetch performed); `xray run -test` passed on the current Vasle config. Router remains in direct mode and disabled, with no Xray process, Vasle nft table, or altered WAN route. Since the user previously warned about loss of internet during proxy activation, actual interception/startup was not attempted; target route/firewall behavior and tunnel connectivity remain unverified.

After the user's explicit approval, recovered empty runtime profile arrays from the protected migration backup, saved a pre-recovery snapshot, retained current DNS/routing option values, and verified 33 restored profiles with the selected profile valid. `serviceAction start` returned success. The router reports Xray running and proxy state active, with the Vasle nft table, IPv4/IPv6 policy rules and local routes present; WAN default route stayed unchanged. Router-side WAN ping and local DNS tests passed. Autoconnect remains disabled. No LAN-client traffic or VPN public egress test was performed, so end-to-end tunnel use and reboot persistence remain unverified.

- [ ] Source tree is safe to publish; no private backup/runtime data or historical sensitive blobs remain accessible in Git history.
- [ ] All required tests pass and evidence is recorded in `DEVELOPMENT_PROGRESS.md`.
- [ ] Independent reviewers have signed off critical areas and all critical/high findings are fixed.
- [ ] Version consistency and release artifacts/checksums are verified.
- [ ] Explicit owner approval received before pushing or publishing.

Latest subscription failure verification (2026-12-11): replaced unsupported Ucode array-form `popen()` DNS resolution with a shell-quoted invocation for the validated host; focused test command `node --test tests/package-install.test.js tests/subscription-ssrf.test.js tests/subscription-url.test.js` passed **10/10**, and `git diff --check` passed. Built focused OpenWrt 25.12.6 `aarch64_cortex-a53` package revision r9 successfully (SHA-256 `c3b74d788fc06d6e04a48448ecfe2ec8d5192f37b077f73271290c72281f2b52`) and installed it locally as an unsigned development package. Retried the router's `refreshAll`: both configured subscriptions returned 38 servers each with 0 duplicates and 0 invalid entries. Restarted Vasle; Xray reports running and transparent proxy active. Router WAN ping, local DNS, default route, fwmark rule, and Vasle nft table checks passed. Autoconnect remains disabled. LAN-client VPN egress and reboot persistence were not tested. Public release/signature gates above remain unresolved.
