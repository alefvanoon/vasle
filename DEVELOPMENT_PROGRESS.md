# Vasle development progress

Updated: 2026-12-15

## OpenWrt network and recovery verification

On 2026-12-15 a fresh OpenWrt 25.12.6 x86-64 QEMU guest with Xray 26.11.9-r2 passed `sh tools/openwrt-real-delay.sh <image.gz> <offline-repos> network`. It ran without external NICs. The guest installed dependencies from signed indexes, copied Vasle source files, generated the Xray configuration through rpcd and used isolated LAN and WAN namespaces.

- Reproduced failed endpoint resolution with an IPv6-only record and with an empty WAN DNS file despite a working local resolver. Both selection cases passed after adding AAAA lookups and router DNS fallback. The IPv6-only check verifies the generated endpoint. It does not establish a remote IPv6 connection.
- Replaced removed Xray DNS proxy settings with `streamSettings.sockopt.dialerProxy`. Normal and strict LAN DNS returned the proxy fixture's distinct answer via IPv4 and IPv6. Real Delay resolved a server hostname during an active connection.
- Reproduced competing startup operations, a lock conflict on guard release and an undeclared Ucode function during active server replacement. RPC activation now waits for the runner, guard release waits for cleanup, and service helpers load before use. One immediate reconnect after disconnect also failed the provider consistency check. The init script now waits up to ten seconds for the runner to clear its readiness marker after procd accepts a stop request. Host tests simulate delayed cleanup and a stuck marker.
- Verified direct traffic, RPC startup, LAN HTTPS through the local VLESS hop, HTTP management access before and during the crash, strict DNS blocking and kill-switch drops during a forced Xray crash, procd respawn, firewall reload, routing recovery with the original PID, manual restart, disconnect, monitored fallback, restart without an alternative, cooldown and recovery after restoring the test hop. The guest verified cron registration. The monitor tests then stopped cron and accelerated polling through fixture timestamps.
- OpenWrt BusyBox awk rejected the slash pattern when rewriting an existing crontab. The schedule helper and package removal hook now match the command path literally. Two consecutive monitor enable and disable cycles passed in a disposable guest. The host regression exercises both filters with BusyBox and checks preservation of an unrelated job.

The separate `sh tools/openwrt-smoke.sh <image.gz> <offline-repos>/packages` run passed both boots with Xray 26.11.9-r2. It checked the guard lifecycle, local Xray probe and counters, preserved startup preferences, failed restart without a selected profile and explicit stop. It did not exercise a live VPN across reboot.

Host verification passed `BUSYBOX=/path/to/busybox make check` (170 tests plus syntax and frontend checks), pinned Ucode compilation, `sh tests/endpoint-runtime.sh`, `sh tests/real-delay-runtime.sh`, `sh tests/health-runtime.sh`, `sh tests/provider-runtime.sh`, `sh tests/refresh-runtime.sh`, `sh tests/operation-runtime.sh`, `sh tests/app-update-runtime.sh`, `sh tests/backup-runtime.sh`, `sh tests/xray-protection.sh` and `sh tests/lan-dns.sh`. The latter exercised TCP and UDP A and TXT queries with the original one-second deadline. Headless Firefox also passed `sh tests/browser-smoke.sh` with simulated LuCI services. Normal dnsmasq workers replaced single-threaded debug mode so a previous TCP session cannot stall the next query.

## Real Delay with router proxying active

Offline OpenWrt 25.12.6 x86-64 under QEMU with Xray 26.11.9-r2 exposed a startup failure. Xray requires a .json filename even with an explicit JSON format. The RPC now creates the private file with that suffix. The fixture uses a local HTTPS destination and waits for network initialization before starting the service.

The clean guest run of `sh tools/openwrt-real-delay.sh <image.gz> <offline-repos>` passed with router proxying active. Real ubus calls returned 277 ms for a candidate, unavailable for invalid credentials, 252 ms for the active profile and 249 ms for the candidate again. These timings reflect emulation and a synthetic local hop. Xray kept the same PID and selection, network status stayed active at each check, HTTPS returned 204 before and after each probe, and the temporary listener and files were removed. The harness installed source files directly. APK installation, browser ACLs, physical hardware and public egress remain outside this test.

`make check` passed 168 host tests plus syntax and frontend checks. `sh tests/real-delay-runtime.sh` passed with the host Ucode interpreter. See [the VM instructions](docs/development.md#real-delay-in-an-offline-openwrt-vm).

## LAN DNS

Both modes intercept LAN port 53 before local exemptions. Normal mode uses ordinary Xray routing for public resolvers and relays private destinations through the proxy to 1.1.1.1. Strict mode uses Xray DNS through the proxy and blocks fallback. See docs/networking.md for scope and local-name limitations.

`make check` passed 141 host tests plus syntax and frontend checks. With UCODE set to the CI-pinned host interpreter, `sh tests/health-runtime.sh`, `sh tests/xray-protection.sh` and `sh tests/lan-dns.sh` passed. The latter used isolated Linux namespaces, Xray 25.12.8 with a synthetic proxy outbound, dnsmasq, test CIDRs and real nftables. Both modes passed IPv4/IPv6 TCP/UDP A and TXT queries with the kill switch, including strict fallback blocking and explicit release. OpenWrt, a remote VPN exit and the reported v0.1.0 guard release error remain unverified.

## Earlier verification

The offline OpenWrt 25.12.6 guest rejected a changed APK key, upgraded a signed fixture, rolled it back through the package handler and preserved the test setting. The handler test stubbed service-state inputs and bypassed rpcd transport. The fixture used disposable keys. Real authorization, publisher releases, IPK and interrupted transactions remain unverified.

The guest also measured nonzero Xray proxy counters through an isolated loopback SOCKS hop. Host Firefox checked English and Persian mobile navigation with simulated LuCI services. Independent LAN and WAN clients, public HTTPS and installed LuCI still require integration tests.

Offline OpenWrt 25.12.6 x86-64 passed the two-boot APK fixture with local restore, checksum and Xray rejection, and injected cron failure recovery. See docs/recovery.md for trust and interruption limits. Full SDK package and network acceptance remain open.

Signing keys have been generated locally. Only public keys are included in source. The owner reports that GitHub signing secrets are configured. A signed GitHub draft, real IPK verification and clean OpenWrt installation tests are pending. Host signing checks used a rebuilt noarch APK and synthetic IPKs with disposable keys.

## Phase 4A and 4B

The cleaned main and Dependabot branches passed the restricted-path check. Pull request #1 retained old references at the last check. Treat historical private material as exposed. Credential rotation and a full content scan remain unverified.

Host checks cover the refresh worker with simulated storage and RPC, selection preservation, fallback recovery, cron failures and Firefox form polling. The update job is temporary. Verify the complete worker lifecycle on isolated OpenWrt before release.

## Current state

Vasle is an engineering prerelease, not production-ready. The source now uses the Vasle LuCI view/menu, `luci.vasle` RPC object, `/etc/config/vasle`, `/etc/vasle/`, `luci-app-vasle`, and `vasle` CLI. The selected-server path generates and validates a Vasle-owned Xray configuration, starts a procd-supervised runner, and activates the namespaced firewall4/nftables and policy-routing helper. Host mocks cover the runner, helper, migration, cron reconciliation, and core existing subscription/UI behavior. Network status now checks ownership and Xray readiness; stop/restart paths verify cleanup before stopping Xray, and the init wrapper refuses procd removal if cleanup fails.

The root installer and standard OpenWrt package recipe are present but no release source, owner, signing key, complete OpenWrt runtime, or physical integration test has been verified. A local OpenWrt 25.12.6 Filogic SDK build produces a Vasle APK for `aarch64_cortex-a53`; Vasle itself is not installed on the router, and its package trust is not provisioned there. In-app Vasle/Xray software updates, validated restore/repair, persistent async jobs, and a tested rollback system are not implemented. Backup restore remains disabled because BusyBox tar normalizes hostile archive paths before a shell whitelist can validate their original names. LAN port 53 enters Xray in both modes. OpenWrt client-path verification remains pending. By explicit user request, the official OpenWrt `xray-core` package was installed on the router through a signed local APK repository. Xray was verified by `xray version`, remains disabled and stopped, and the router's default IPv4 route remained present. Vasle, traffic interception, DNS, firewall, and routing configuration were not changed. No remote or public release actions were performed.

## Privacy and release blockers

- Legacy router config/data was moved from tracked source paths to ignored `local-private/legacy-router-state/`; migration uses runtime paths and tests use sanitized fixtures. Historical IPKs remain locally under ignored `dist/` and are removed from the current index.
- The owner confirmed authority and selected GPL-3.0-or-later. LICENSE and package metadata are in place.
- The package recipe built locally with the official OpenWrt 25.12.6 Filogic SDK after normalizing the prerelease version for APK. The package was not installed or executed on OpenWrt. The README install command is intentionally a placeholder and fails closed until a publisher configures the source and compatible release assets.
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
- The network helper covers one LAN. Router interception, strict public LAN DNS and the session kill switch are separate opt-ins. Multi-LAN behavior remains unsupported.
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
- An official OpenWrt 25.12.6 `mediatek/filogic` SDK was downloaded and its published SHA-256 verified. Package compilation was attempted after linking this package and the version-matched feeds, but did not complete: the local injected proxy preload conflicts with the SDK host libc, while removing the preload allows host tools but makes source mirror downloads time out. No package artifact was produced. The router was not modified.
- Retried with a `curl` wrapper that invokes `proxychains4` for SDK source fetches while unsetting the incompatible global `LD_PRELOAD` for SDK host tools. A focused package build using `make -C package/luci-app-vasle TOPDIR="$PWD" compile V=s` succeeded. The resulting `luci-app-vasle-1.0.0_rc1-r1.apk` has architecture `aarch64_cortex-a53`; host `apk verify --allow-untrusted` passed and SHA-256 is `485bf7c6ee4b808f027fe98fdc32f57bb2c8e344e971593c2f226951895ea0db`. The artifact was copied to the local Downloads directory. This is a package artifact check only: dependencies, package trust on the router, installation, LuCI, procd, Xray, and networking remain unverified. The full SDK package target was not completed because its default target configuration attempted unrelated kernel-module builds; the local focused build bypassed that full dependency build.
- At the user's request, installed official `xray-core` 26.11.9 on the OpenWrt 25.12.6 router. The official feed index was downloaded using proxychains and verified against the router's existing OpenWrt 25.12 key; the router's APK simulation selected only Xray and reported its already-installed `libc` and `ca-bundle` dependencies satisfied. `apk add` completed without `--allow-untrusted`. `xray version` reported Xray 26.11.9 (Go 1.27.4, linux/arm64); UCI `xray.enabled.enabled` is `0`, `/etc/rc.d` has no Xray boot link after disabling package autostart, and `pgrep -x xray` found no running process. The default IPv4 route remained `default via 192.168.70.1 dev wan`; overlay showed 44.4 MiB available afterward. No Xray configuration was activated and no Vasle, firewall, DNS, or routing configuration was changed. This verifies package installation only, not a VPN connection or service integration.
- The GitHub CI workflow is configured but has not run. `ShellCheck`, full OpenWrt SDK dependency/target build, package-manager lifecycle, procd behavior, nftables/kernel behavior, router reboot, and resource measurements remain unverified. Only the focused package recipe has built.
- A separate `git diff --no-index --check /dev/null` loop passed for 53 untracked publishable files. The CI workflow YAML parsed successfully.
- The network helper mock suite is 11 tests. Xray runner tests use a fake Xray process. These checks do not prove nftables or Xray behavior on OpenWrt.
- At the user's explicit request, Vasle was installed on their OpenWrt 25.12.6 `mediatek/filogic` / `aarch64_cortex-a53` router as APK package `luci-app-vasle` `1.0.0_rc1-r5` (displayed by CLI as `Vasle 1.0.0-rc.1`); Xray Core 26.11.9 was already installed and reused. The focused SDK build completed and the local/remote APK SHA-256 matched (`2ded99e7a8af170ff2a82674d836c1a42c3e7b29f3f493736233410fb4b29c0b`). OpenWrt package installation added official `coreutils`/`coreutils-stat` dependencies in the earlier transaction, with dependencies resolved through locally staged OpenWrt indexes verified against the router's existing OpenWrt key. The locally built Vasle APK was unsigned and therefore installed with `--allow-untrusted`; this is a one-off development install, not an acceptable public installer trust method.
- The install migrated the legacy profile data and preferences (`/etc/vasle/migration-status`=`complete`); byte comparisons confirmed Vasle data equals the preserved legacy source and its migration backup. The original source was retained. A package smoke check verified the `luci.vasle` ubus object and its methods register, and `status`, `getData`, and `diagnostics` RPC calls respond. This exposed and fixed target Ucode compatibility issues: the RPC file now has a `.uc` suffix, unsupported non-capturing regex groups were removed, forward-referenced helpers were reordered, and absent IPv4/IPv6 FIB tables correctly count as empty in inactive status. The route status fix has a host regression test.
- Vasle and Xray autostart links are disabled; no Xray process or Vasle nft table was present. The router's default IPv4 route remained `default via 192.168.70.1 dev wan`. The dashboard/RPC reports the migrated selected profile, but no VPN connection was attempted and no traffic interception, DNS, firewall, or routing changes were activated. These limited checks do not verify VPN functionality, reboot persistence, disable/recovery under active traffic, or general compatibility.
- At the end of the install smoke-check phase, host tests `node --test tests/network-service.test.js tests/package-install.test.js tests/migration.test.js` passed **32/32**; `git diff --check` passed. Full `make check` was not rerun after those fixes. No commit, push, or publication was performed.
- After the user reported Vasle said Xray was missing, read-only inspection confirmed `xray-core` 26.11.9 was installed at `/usr/bin/xray`. The fault was `fs.access()` boolean results compared to numeric zero in `applyCandidate()`. Updated both binary discovery and existing-config detection to use the documented boolean semantics, added a regression assertion, and built package revision `1.0.0_rc1-r6`. Targeted tests `node --test tests/xray-candidate.test.js tests/package-install.test.js` passed **8/8**; focused SDK package compilation succeeded. The local and router-staged APK SHA-256 matched (`e5b236acfe00a59def7102f64f9d590098c0958e1c0132d3d6b6447185b4eaa3`), and revision r6 was installed with `/dev/null` as its repository file because all dependencies were already present. On-router checks confirmed `access('/usr/bin/xray','x')` is true, `luci.vasle` is registered, status RPC responds, and Xray remains stopped with no Vasle nft table; WAN default route was unchanged. No VPN start/config activation was attempted, so connection behavior remains unverified.
- After the user reported that transparent proxy was not active and subscription saving failed, read-only router checks found repeated `IPv4 routing table inspection failed` on attempted starts. OpenWrt returns a nonzero result and “FIB table does not exist” when the Vasle policy table has not yet been created; the helper incorrectly rejected this clean initial state. The route conflict check now treats that specific condition as an empty table, and the mock models it. Strict Ucode also exposed forward references in subscription URL validation; helper definitions were reordered before callers. Focused tests `node --test tests/network-service.test.js tests/subscription-url.test.js tests/rpc-temp-security.test.js tests/package-install.test.js` passed **32/32**; `git diff --check` passed. The focused OpenWrt SDK package build succeeded as `luci-app-vasle-1.0.0_rc1-r7.apk`, SHA-256 `cd53d093dc891a863c6533942ffa0f215808d27d3aadd73584148d0ec1a57e18`.
- At the user's request, installed r7 on the router with its existing dependencies and retried saving the provided subscription as “Main”; the authenticated `saveSubscription` RPC returned success and the subscription count became 1. The URL was not fetched and the subscription was not refreshed. Read-only Xray `run -test` reported the currently generated Vasle config valid. Router remained `vasle.main.enabled=0`, provider `direct`, network status `inactive`, no Xray process or Vasle nft table, and default WAN route unchanged. No transparent proxy was applied because that mutates LAN routing and firewall state; user had warned that a failed proxy switch could cut off internet. Actual startup, nftables/kernel behavior, and VPN connectivity remain unverified pending explicit authorization to activate.
- After the user explicitly approved activation, the first start safely refused because the current Vasle JSON contained no profiles. The migration backup still contained 33 servers and the prior subscription. Preserved the current JSON at `/etc/vasle/migration/v1/data-before-recovery-r7.json`, merged the backup profiles/subscription into the empty runtime profile list while retaining current DNS/routing option fields, and saved the requested “Main” subscription. A runtime validation check reported 33 profiles valid and the selected profile valid. The prior reason the runtime data became empty is unknown; both the pre-recovery snapshot and original migration backup remain protected.
- Retried `ubus call luci.vasle serviceAction '{"action":"start"}'`; RPC returned `{"result":true}`. On-router status now reports provider `xray`, Xray running, and transparent proxy `active`; the `inet vasle` nft table exists; IPv4 and IPv6 fwmark policy rules and local routes are present; the router's default WAN route remains unchanged. Router-side ping to `1.1.1.1` and DNS lookup through local DNS both passed. `autoconnect=0`, so start is not set to persist across reboot. This confirms service/rule activation and router WAN/DNS reachability only; no LAN client request or VPN egress/public-IP check was possible, so actual client tunnel traffic remains unverified.
- Available on this host: Node.js, POSIX shell, C compiler, CMake, and host nft CLI. Ucode, ShellCheck, opkg, OpenWrt SDK/buildroot, and a compatible OpenWrt runtime are unavailable. The host `apk` command is not OpenWrt's package environment.
- No full OpenWrt SDK dependency build, `nft` kernel validation, router test, reboot test, or resource measurement has completed. The focused package recipe produced an APK as recorded above.
- Final independent updater, restore, and release automation reviews found no safe code implementation to enable without publisher trust inputs or target verification; those features remain disabled and their gates are documented in `docs/updates.md`, `docs/recovery.md`, and `docs/releasing.md`.

### 2026-12-12 — Provider recovery and isolated service checks

- `make check` passed with type-aware ESLint and stricter TypeScript checks. `node --test --test-isolation=none tests/*.test.mts` passed 124 tests.
- The RPC module compiled with Ucode. `sh tests/provider-runtime.sh` passed using the host Ucode interpreter and simulated service, storage and UCI operations.
- `sh tools/openwrt-smoke.sh <image.gz> <packages-directory>` passed both boots on a disposable OpenWrt 25.12.6 x86-64 QEMU disk. The guest installed coreutils-stat from an authenticated local package index. Shutdown and failed restart preserved the enabled flag, boot preferences persisted, and manual stop disabled the service. No network adapters, Xray process or full Vasle package were used. See [development instructions](docs/development.md).

### 2026-12-12 — LAN protection and monitored recovery

- `node --test --test-isolation=none tests/*.test.mts` passed 128 tests. The RPC Ucode compiled. `sh tests/health-runtime.sh` exercised simulated probe failures, recovery, fallback rollback, cooldown and successful failover with the host Ucode interpreter.
- `sh tests/xray-protection.sh` validated the generated configuration offline with Xray 25.12.8.
- `sh tools/openwrt-smoke.sh <image.gz> <packages-directory>` passed both boots with the updated fixture. OpenWrt 25.12.6 x86-64 installed Xray 26.11.9 from the offline index. The test created, replaced, retained and removed the separate guard table, then verified a local HTTP response through the generated probe listener and a SOCKS hop. The guest had no external interfaces.
- Real client DNS behavior, LAN forwarding, flow offloading, firewall reload, public HTTPS probe reachability and external provider failover still require isolated integration coverage.

### Package upgrade autostart regression

GNU Make expanded the post-install UCI lookup to an empty string, causing unconditional autostart removal. Escaped the lookup and added Make expansion of all four lifecycle hooks with simulated enabled, disabled and missing UCI values. `node --experimental-strip-types --test tests/package-install.test.mts` passed 4/4 on the host. SDK-built APK/IPK upgrades and reboot behavior still need isolated OpenWrt verification.

### Offline upgrade hooks and monitored recovery

`sh tools/openwrt-smoke.sh <image.gz> <packages-directory>` passed prepare and verify on isolated OpenWrt 25.12.6 x86-64. Make-expanded hooks disabled boot links on disabled configuration and preserved both enabled links across simulated upgrade and reboot. The guest ran the Ucode recovery scenarios with mocked probe responses and separately passed a real loopback Xray SOCKS probe. Recovery now verifies tunnel health after service or routing restarts and fallback rollback. Full Vasle package transactions, public HTTPS and LAN forwarding remain unverified.

### Monitoring and LuCI status

`make check` passed 132 host tests, syntax, lint, type checks and asset verification. With the local Ucode build on PATH via UCODE and LD_LIBRARY_PATH, `sh tests/health-runtime.sh`, `sh tests/provider-runtime.sh` and `sh tests/refresh-runtime.sh` passed. The plugin compiled with the CI dynamic imports. `sh tools/openwrt-smoke.sh <image.gz> <packages-directory>` passed both boots with both Xray listeners directed to local fixtures. The subsequent verification flag and refresh summary were checked on the host. See the [implementation roadmap](docs/roadmap.md) for remaining phases.

### Subscription refresh after reload

LuCI resumes active updates via the write-authorized progress RPC. Read-only status retains aggregate results for 15 minutes. Cancelled jobs reject late commits. `sh tests/refresh-runtime.sh` with the cached host Ucode build passed, as did `npm run build`, `make syntax frontend`, `git diff --check` and `node --experimental-strip-types --test --test-concurrency=1 tests/*.test.mts` (133/133). Two parallel `make check` runs each timed out in a different Xray runner shutdown test. Both passed serially. Real rpcd cancellation and browser reload remain unverified.

### Xray shutdown and cleanup retries

The slow-child regression reproduced duplicate TERM delivery before the fix. The runner now delegates TERM to stop_child after interception cleanup. Host tests wait for a logged cleanup failure before releasing the fixture, handle already-exited runners and retain the seven-second deadline. `make check` passed 134/134 tests plus syntax and frontend checks. A second parallel `make test` passed. The earlier intermittent timeouts were not conclusively attributed to duplicate delivery. Target procd shutdown remains unverified.

### RPC source separation

Split storage, validation, subscriptions, provider transitions, recovery and related code into ordered source units. `npm run build:rpc` changed only two blank lines in the assembled plugin. Host Ucode provider, health and refresh runtime scenarios passed. The source units share a single runtime scope. Packaged rpcd integration remains pending.

### APK hook lifecycle and server filtering

The offline guest reproduced an APK removal error with the opkg action check. The APK build now selects removal in the two deinstall hooks. `sh tools/openwrt-smoke.sh IMAGE.gz APK_DIRECTORY SDK_APK` passed both boots with disposable signed fixture APKs. SDK defaults, release dependencies, interrupted transactions and IPKs remain unverified. Host tests passed 135/135 after updating the cron fixture to expand Make syntax. LuCI filters by subscription, favorite and transport and limits bulk ping and lowest-ping selection to visible rows.

### Exclusive operations and backup structure

The offline `sh tools/openwrt-smoke.sh IMAGE.gz APK_DIRECTORY SDK_APK` passed both boots, including the signed fixture, lock contention, interruption and CLI backup check. Host `sh tests/operation-runtime.sh` and `sh tests/backup-runtime.sh` with UCODE and UCODE_LIB pointing to the local build passed. `sh tools/check-history.sh` found no restricted paths in local reachable history. This does not resolve historical exposure or publisher decisions.

One parallel run timed out during Xray cleanup (134/135). `node --experimental-strip-types --test --test-concurrency=1 tests/*.test.mts` passed 135/135. `make syntax frontend` passed. The default test target now runs the runner file separately with the same deadlines. `make check` passed 121 general and 14 runner tests plus syntax, lint, types and asset verification. Contention remains a possible cause of the earlier timeout.

## Pending work and blockers

1. Complete OpenWrt VM/hardware verification; host checks do not validate router APIs or networking.
2. Confirm the public repository owner and release source before publication.
3. Configure and test publisher authentication for both opkg and apk; the APK signing key must be provisioned through a trusted channel.
4. Build `luci-app-vasle` with a supported OpenWrt SDK; validate Ucode/rpcd/procd and package pre/post-install behavior on an isolated target.
5. Verify generated configs and actual Xray routing, firewall4/nftables, TCP/UDP, DNS, IPv4/IPv6, disable/recovery, boot, and firewall/network reload behavior in isolated OpenWrt, then physical hardware.
6. Implement shared independent Vasle/Xray updater flows and durable progress after publisher trust and target package ownership are established. Restore/repair/rollback remain unavailable; do not enable archive restore until raw archive names can be validated safely on the target BusyBox build.
7. Add signed per-target release metadata/artifacts and release automation only after publisher keys and package compatibility are configured. Current `install.sh` cannot install until this exists.
8. Resolve tracked-history privacy before any public publication. The router backup in the initial commit cannot be made safe by removing it only from the current tree; no history rewrite is authorized.

Latest user-reported subscription failure (2026-12-11): router's Ucode runtime rejected the `popen(argv-array)` invocation used to resolve subscription hosts, so the fetch path reported an empty feed. Changed it to invoke `nslookup` through `popen(command, 'r')` with the already-validated hostname shell-quoted. Host regression tests now assert this exact safe invocation. Targeted command `node --test tests/package-install.test.js tests/subscription-ssrf.test.js tests/subscription-url.test.js` passed **10/10**; `git diff --check` passed.

Built OpenWrt 25.12.6 `aarch64_cortex-a53` APK `luci-app-vasle-1.0.0_rc1-r9` using the cached official SDK; focused package compile succeeded. SHA-256: `c3b74d788fc06d6e04a48448ecfe2ec8d5192f37b077f73271290c72281f2b52`. Installed as an unsigned local development package using `apk --repositories-file /dev/null --keys-dir /etc/apk/keys add --allow-untrusted`; do not treat this as a trusted public update mechanism. Revision r9 adds a package-upgrade guard so the legacy `prerm` stop path does not deactivate the network during package replacement. The prior r8 upgrade had left Vasle in direct/disabled mode; after r9 installation, the explicit `refreshAll` RPC succeeded for both saved subscriptions, each returning 38 servers, 0 duplicates, and 0 invalid entries. Restarted Vasle via its authenticated LuCI ubus RPC. Final router checks: provider `xray`, Xray running, transparent proxy `active`, Vasle nft table present, fwmark policy rule present, WAN ping passed, local DNS lookup passed, and default WAN route present. Autoconnect remains disabled. No LAN-client egress or reboot test was performed, so end-to-end tunnel traffic and persistence remain unverified. No credentials, subscription URLs, or server identifiers were recorded here.
