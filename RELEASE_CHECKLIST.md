# Vasle release checklist

**Target:** `v1.0.0`
**Current release state:** NOT READY — no OpenWrt package has been built or integration tested.
**Last reviewed:** 2026-12-11

Do not mark an item complete without evidence. Distinguish host tests from isolated OpenWrt integration and physical hardware verification. No remote publication or live-router testing is authorized.

## Active release blockers

- The router backup and historical IPK files have been removed from the current Git index; the local copies remain. The initial Git commit still contains the backup. Do not publish this history. History rewriting requires separate owner approval.
- The source has no license or copyright statement. A provisional license recommendation is documented, but a rights holder must confirm before a license grant or public release.
- No Vasle release-signing key or signed package artifacts exist. The bootstrap must fail closed until a trusted release key/signature workflow is provisioned; a checksum from the same HTTPS host is not publisher authentication.
- APK package trust is not provisioned by Vasle; the APK installer path currently depends on a compatible key already present in the router keyring. A clean-router key bootstrap and test are required.
- No supported OpenWrt VM/SDK or physical test router is available in this workspace. Installer/package, Ucode/rpcd/procd, Xray, firewall, DNS, and routing integration remain unverified.
- The configured GitHub origin has not been fetched or checked for public visibility. No remote publication or release has been authorized.
- The in-app Vasle/Xray software updaters, validated restore/repair, persistent operation progress, and tested rollback flows are not implemented. CLI commands report unavailable operations honestly.
- `install.sh` restores backed-up settings on a detected package-manager failure or trapped signal, but cannot repair package-manager state after power loss or a crash that prevents the shell trap from running.
- The installer warns about an existing `/etc/init.d/xray` service and does not stop it. Conflict handling and service ownership still need an OpenWrt target test.
- Only host mocks and static checks have run. Pinned Ucode compilation and a redacted source-tree secret scan passed locally, but the GitHub workflow has not run. ShellCheck, SDK package build, package-manager lifecycle, live Ucode/rpcd APIs, procd, Xray, firewall4/nftables, DNS, IPv4/IPv6, and router-recovery behavior remain unverified.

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
- [ ] The procd startup race is addressed in code by retrying network activation after Xray readiness; actual router reboot/autoconnect remains unverified.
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
- [ ] `ShellCheck`, OpenWrt SDK package build, APK/opkg package lifecycle, nftables/kernel behavior, and router/hardware tests remain unverified or unavailable.
- [ ] `make package` — attempted on 2026-12-11 and blocked with exit 2: no `OPENWRT_BUILDROOT` is available. No package artifact was built.
- [ ] GitHub CI workflow — configured but not executed from this workspace.
- [ ] No package artifact or measured resource result is available.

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

- [ ] Source tree is safe to publish; no private backup/runtime data or historical sensitive blobs remain accessible in Git history.
- [ ] All required tests pass and evidence is recorded in `DEVELOPMENT_PROGRESS.md`.
- [ ] Independent reviewers have signed off critical areas and all critical/high findings are fixed.
- [ ] Version consistency and release artifacts/checksums are verified.
- [ ] Explicit owner approval received before pushing or publishing.
