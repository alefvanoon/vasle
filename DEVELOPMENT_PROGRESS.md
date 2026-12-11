# Vasle development progress

Updated: 2026-12-11

## Current state

Vasle is an engineering prerelease, not production-ready. The source now uses the Vasle LuCI view/menu, `luci.vasle` RPC object, `/etc/config/vasle`, `/etc/vasle/`, `luci-app-vasle`, and `vasle` CLI. The selected-server path generates and validates a Vasle-owned Xray configuration, starts a procd-supervised runner, and activates the namespaced firewall4/nftables and policy-routing helper. Host mocks cover the runner, helper, migration, cron reconciliation, and core existing subscription/UI behavior. Network status now checks ownership and Xray readiness; stop/restart paths verify cleanup before stopping Xray, and the init wrapper refuses procd removal if cleanup fails.

The root installer and standard OpenWrt package recipe are present but no release source, owner, signing key, SDK build, OpenWrt runtime, or physical target has been verified. In-app Vasle/Xray software updates, validated restore/repair, persistent async jobs, and a tested rollback system are not implemented. Backup restore remains disabled because BusyBox tar normalizes hostile archive paths before a shell whitelist can validate their original names. DNS port 53 bypasses interception; DNS leak protection is not implemented. No live router, remote, or public release actions were performed.

## Privacy and release blockers

- The tracked router backup is still present in the local workspace at `backups/router-prechange-20261210.tar.gz` with restrictive local permissions and is excluded from new distribution. Its deletion is staged from the current index, but the initial Git commit still contains it. Do not inspect/package it or rewrite history without owner approval; public release is blocked until history is remediated.
- Legacy router config/data was moved from tracked source paths to ignored `local-private/legacy-router-state/`; migration uses runtime paths and tests use sanitized fixtures. Historical IPKs remain locally under ignored `dist/` and are removed from the current index.
- The current source tree has no license or copyright grant. A GPL-3.0-or-later proposal is documented but no license text has been added pending rights-holder confirmation.
- The configured Git remote has not been fetched or used. Do not copy its identity into release metadata. There is no confirmed public owner/repository URL or release signing setup.
- The package recipe and installer have not been built or executed on OpenWrt. The README install command is intentionally a placeholder and fails closed until a publisher configures the source and compatible release assets.
- The initial independent release review found that APK trust currently depends on a preconfigured trusted keyring; the installer does not bootstrap or pin a Vasle signing key. A clean-router authenticated APK flow is still blocked.

## Workstreams

| Workstream | Owner | Status | Evidence / boundary |
|---|---|---|---|
| Repository inventory and tests | `repo_inventory`, `test_discovery` | Complete | Source/deployment coupling and baseline tests inventoried. |
| OpenWrt compatibility research | `openwrt_compat` | Complete; target unverified | 25.12/apk is a possible first target; no Vasle SDK build/runtime. |
| Architecture review | `architecture_review` | Complete | Namespace, ownership, migration, and clean-router architecture reviewed. |
| RPC security fixes | `rpc_security_fix` | Complete; runtime unverified | Ucode input/temp/log fixes and regression tests integrated. |
| Legacy migration | `legacy_migration` | Complete; OpenWrt hook unverified | Idempotent helper copies validated profile data and known settings, keeps backups, never enables network. |
| Xray runner/service | `packaging_installer` | Complete; integrated behavior unverified | Fixed binary paths, config validation, process identity/readiness, procd service and fake-binary tests. |
| Firewall/PBR helper | `network_service` | Complete; kernel behavior unverified | Namespaced nft table, exact owned policy cleanup, lock, TCP/UDP and IPv4/IPv6 candidates, mock tests. |
| Public docs/CI baseline | `public_docs_ci` | Complete; release workflow incomplete | Docs, policy files, issue templates, and host CI added. |
| Independent Xray/network review | `network_xray_review` | Complete; findings addressed in source | Crash cleanup, binary fallback, config generation, DNS bypass, and locking reviewed. |
| Independent integrated RPC/service review | `vasle_integration_review` | Complete; fixes integrated | Provider-switch ordering, fail-open cleanup reporting, stale outbound fallback, candidate locking, package layout reviewed. |
| Independent installer/package/security review | `vasle_installer_security_review` | Complete; fixes integrated | Cron removal, install interruption recovery, symlink checks, source/license/release blockers reviewed. |
| Final integrated network review | `final_network_review` | Complete; two high findings fixed; kernel limitations remain | Added post-readiness network activation retries and safe direct-mode fallback when a subscription change removes the selected Xray profile. Mock regression coverage added. |
| Final integrated security/privacy review | `final_security_privacy_review` | Complete; no confirmed critical/high runtime vulnerability | Confirmed historical backup/IPK artifacts in the initial commit; current index deletions do not remediate history. Found and fixed broad cron-line deletion. No backup contents were inspected. |
| Final integrated release/docs review | `final_release_docs_review` | Complete; release blocked | Added migration result reporting, existing Xray service warning, and APK trust caveat. No OpenWrt package or release source exists. |
| Final updater gap review | `updates_gap` | Complete; no safe implementation without trust inputs | Confirmed updater operations fail closed; no update RPC exists. Publisher trust, target package ownership, asynchronous jobs, and rollback tests are prerequisites. |
| Final restore safety review | `restore_gap` | Complete; restore remains disabled | BusyBox tar listing normalizes unsafe prefixes and archive links may escape staging; no compatible BusyBox/OpenWrt runtime is available to validate a safe extractor. |
| Final release automation review | `release_automation_gap` | Complete; documented gate only | Added `docs/releasing.md`; no artifact publishing workflow is appropriate before owner, license, target matrix, build, and trust setup exist. |
| Integration and final acceptance | Root | Complete; NO-GO | Final host suite and source checks pass; unresolved release blockers and unavailable target verification are recorded in the checklist. No router, remote, tag, or public release action occurred. |

## Architectural decisions

- One authenticated `luci.vasle` Ucode/RPC object is the mutation authority. LuCI and the CLI call the same ubus methods.
- UCI preferences live in `/etc/config/vasle`; profile/subscription and generated Xray configuration live in protected `/etc/vasle/`; volatile service ownership lives under `/var/run/vasle`.
- Clean install starts in direct mode and does not enable service boot links. Xray and traffic interception start only after a valid server is selected and the user connects. Connect-on-boot is separate.
- Vasle owns only its Xray config/process, `inet vasle` table, and recorded marks/routes. It does not overwrite `/etc/xray/config.json`, package-managed Xray binaries, external proxy services, or dnsmasq settings.
- Migration imports only validated legacy data and known UCI preferences, leaves source files intact, records private snapshots, and never starts network services.
- The network helper currently bypasses TCP/UDP port 53, captures one LAN interface, and does not intercept router-originated traffic. DNS leak prevention and multi-LAN behavior are explicitly unsupported.
- The network helper records a `pending=` intent before each route/rule mutation and reconciles exact pending artifacts on cleanup or next start. Host tests cover a route/rule mutation followed by a failed command result. Durability and interruption behavior still need isolated OpenWrt/kernel verification.
- The helper exposes read-only health states; RPC and LuCI surface unhealthy or transitioning states. The Xray init wrapper uses native procd helpers directly and refuses service deletion after network cleanup failure; target procd semantics remain unverified.
- The runner retries traffic-interception activation only after it has published a validated Xray readiness marker. If a subscription update or deletion removes the active selected profile, the RPC path stops Xray/interception and changes to direct mode before saving the replacement list. On termination, it keeps Xray alive and retries cleanup until interception removal succeeds.
- Firefox VPN integration remains optional and expects a separately installed Arman core. It is not downloaded or bundled. Its upstream interface and current adapter have not been validated on OpenWrt.
- Current Ucode RPC handlers are synchronous in rpcd's Ucode plugin; they can block rpcd during fetches/restarts. Long-running update/restore features require an async worker and durable job state.
- Do not use the owner's router as an integration environment. Do not publish, push, rewrite history, or change remote settings.

## Verification log

Record only commands run after the latest code changes.

- `make check` passed on 2026-12-11: **107/107 Node host tests**, JavaScript syntax, POSIX shell syntax for root scripts/init services, and tracked-file whitespace check.
- Built the Ucode compiler at pinned commit `b885dd0fe1e974551fb1233ca5f3aa74d80b74d9` in `/tmp` and compiled the RPC module with `uci` and `luci.sys` treated as dynamic OpenWrt runtime imports; syntax compilation passed. This does not verify live module APIs or rpcd behavior.
- Recompiled the integrated RPC module after the final source changes with the pinned local Ucode compiler; syntax compilation passed. Ucode runtime/rpcd APIs remain unverified.
- Gitleaks 8.30.1 scanned a sanitized snapshot of 61 current publishable regular source files and passed with full redaction. The snapshot deliberately excluded `backups/`, `dist/`, `local-private/`, symlinks, and Git history; it does not establish that the full checkout or history is clean.
- `make package` was attempted and exited 2 because `OPENWRT_BUILDROOT` is unavailable. No package artifact was built.
- The GitHub CI workflow is configured but has not run. `ShellCheck`, OpenWrt SDK package build, package-manager lifecycle, procd behavior, nftables/kernel behavior, router reboot, and resource measurements remain unverified.
- A separate `git diff --no-index --check /dev/null` loop passed for 53 untracked publishable files. The CI workflow YAML parsed successfully.
- The network helper mock suite is 11 tests. Xray runner tests use a fake Xray process. These checks do not prove nftables or Xray behavior on OpenWrt.
- Available on this host: Node.js, POSIX shell, C compiler, CMake, and host nft CLI. Ucode, ShellCheck, opkg, OpenWrt SDK/buildroot, and a compatible OpenWrt runtime are unavailable. The host `apk` command is not OpenWrt's package environment.
- No OpenWrt package build, `nft` kernel validation, router test, reboot test, or resource measurement has completed.
- Final independent updater, restore, and release automation reviews found no safe code implementation to enable without publisher trust inputs or target verification; those features remain disabled and their gates are documented in `docs/updates.md`, `docs/recovery.md`, and `docs/releasing.md`.

## Pending work and blockers

1. Complete OpenWrt VM/hardware verification; host checks do not validate router APIs or networking.
2. Obtain rights-holder/license confirmation and a confirmed public repository owner/source before adding license/release metadata.
3. Configure and test publisher authentication for both opkg and apk; the APK signing key must be provisioned through a trusted channel.
4. Build `luci-app-vasle` with a supported OpenWrt SDK; validate Ucode/rpcd/procd and package pre/post-install behavior on an isolated target.
5. Verify generated configs and actual Xray routing, firewall4/nftables, TCP/UDP, DNS, IPv4/IPv6, disable/recovery, boot, and firewall/network reload behavior in isolated OpenWrt, then physical hardware.
6. Implement shared independent Vasle/Xray updater flows and durable progress after publisher trust and target package ownership are established. Restore/repair/rollback remain unavailable; do not enable archive restore until raw archive names can be validated safely on the target BusyBox build.
7. Add signed per-target release metadata/artifacts and release automation only after publisher keys and package compatibility are configured. Current `install.sh` cannot install until this exists.
8. Resolve tracked-history privacy before any public publication. The router backup in the initial commit cannot be made safe by removing it only from the current tree; no history rewrite is authorized.
