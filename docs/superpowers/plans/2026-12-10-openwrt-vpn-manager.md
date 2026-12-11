# OpenWrt VPN Manager Implementation Plan

> **For agentic workers:** execute task-by-task and keep the router's network services unchanged during package development.

**Goal:** Build and locally package an authenticated LuCI VPN Manager for the observed OpenWrt 24.10.1 Xray setup.

**Architecture:** A LuCI JS page calls a narrow rpcd ucode object. UCI stores provider/autostart state; a private JSON file stores subscriptions. The backend validates and atomically applies Xray outbound changes while retaining the user's existing inbounds, DNS, and routing.

**Tech Stack:** LuCI JavaScript, rpcd ucode, UCI, Xray JSON, BusyBox/OpenWrt utilities, Node built-in test runner for pure parsing/config logic.

**Spec:** `docs/superpowers/specs/2026-12-10-openwrt-vpn-manager-design.md`

## Global Constraints

- Target OpenWrt 24.10.1 on `aarch64_cortex-a53`; package is architecture independent.
- Preserve existing Xray inbounds, routing, and DNS; validate candidate JSON before activation and rollback on failure.
- Do not enable `transparent_proxy`, switch providers, install Arman VPN core, or reboot during development.
- Keep authenticated operations behind LuCI/rpcd ACLs; never execute user-provided strings as shell commands.
- Keep tokens, subscription URLs, and credentials out of logs and RPC status results.

## Review Focus

- Malformed Base64, URI escapes, ports, credentials, and link fragments must fail cleanly — parser tests.
- Duplicate links and subscription refresh must preserve selected IDs and favorite flags — update tests.
- Invalid Xray candidates and restart failures must preserve the previous config — apply/rollback tests.
- Repeated start/stop calls must not duplicate or remove unrelated firewall state — backend idempotency tests.
- Missing Arman core/token/API must degrade to unavailable status without leaking tokens — adapter tests.

---

### Task 1: Package scaffold and private state

**Files:** package Makefile/build script, LuCI menu JSON, rpcd ACL JSON, UCI defaults, README/install/uninstall scripts, initial view shell.

**Deliverable:** an installable `luci-app-vpn-manager` IPK with menu entry and no service/network changes.

- [ ] Create package metadata and post-install cache refresh.
- [ ] Add read/write ACLs only for the app's UCI section and named `luci.vpn_manager` methods.
- [ ] Add package smoke checks for JSON validity, paths, and IPK contents.
- [ ] Build the IPK and inspect its contents before router installation.

### Task 2: Subscription and Xray profile core

**Files:** pure JS parser/config module and Node tests; backend subscription persistence and candidate validation.

**Interfaces:** parser accepts VLESS, VMess, Base64 feed, and manual profiles; it returns normalized server objects with stable IDs. Config builder replaces only the selected outbound in the existing Xray JSON.

- [ ] Test VLESS/VMess parsing, supported transports/security, malformed input, and duplicate identity before implementation.
- [ ] Implement normalized parsing and deterministic server IDs.
- [ ] Test subscription refresh preservation of selection/favorites and candidate generation.
- [ ] Implement private persistence, bounded imports, update failure handling, and Xray test/atomic rollback.

### Task 3: rpcd operations and provider adapters

**Files:** `luci.vpn_manager` ucode module and ACL additions.

**Interfaces:** `status`, `subscriptions`, `mutate_subscription`, `import_links`, `refresh_subscription`, `select_server`, `test_latency`, `service_action`, `set_autostart`, `set_provider`, `diagnostics`, `logs`, `clear_logs`, and Firefox adapter methods.

- [ ] Add safe status and diagnostics methods; test missing packages and service scripts.
- [ ] Implement allowlisted service/provider operations with idempotent state checks.
- [ ] Implement optional Arman loopback API adapter; missing binary/token returns a clear unavailable state.
- [ ] Verify ACL denial for unlisted methods and absence of secrets in returned data/logs.

### Task 4: LuCI screens and release

**Files:** responsive LuCI view/CSS, README, install/rollback scripts, build artifact.

- [ ] Add overview, subscriptions, server table, Firefox VPN, settings, and diagnostics sections.
- [ ] Add polling without full reload, search/sort/favorites/latency controls, and confirmations for provider/service changes.
- [ ] Run parser tests, syntax checks, ACL/menu validation, and package build.
- [ ] Install the LuCI package only; smoke-test the page and read-only APIs while leaving VPN services untouched.
- [ ] Record tested behavior and limitations; provide the package and private backup locations.
