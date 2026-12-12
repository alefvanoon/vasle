# Vasle implementation roadmap

## 1. Reliability and distribution

- [x] Preserve autostart in Make-expanded hooks and verify both boot links in offline OpenWrt.
- [x] Check tunnel health after monitored restarts and rollback.
- [ ] Install, upgrade and remove signed Vasle APK and IPK builds in disposable guests. Check settings, service links and cleanup after interrupted upgrades.
- [ ] Exercise IPv4 and IPv6 LAN clients against an isolated WAN endpoint. Verify TCP, UDP, DNS, management access, kill switch, firewall reload, reboot and WAN recovery.
- [x] Record the approved GPL-3.0-or-later grant and align package metadata.
- [ ] Resolve historical privacy and publisher trust before publication. Keep VERSION authoritative.

## 2. Architecture

- [x] Separate session-specific tunnel verification from routing and process status.
- [x] Assemble the RPC plugin from ordered source files and test exclusive service changes under contention and interruption.
- [ ] Exercise the assembled plugin through real rpcd with LuCI dependencies installed. Verify storage, validation, subscriptions, provider transitions and recovery in the packaged environment.
- [x] Extract shared provider, connection and subscription actions and reject failed operation results before success notifications.
- [x] Separate subscription import, bulk latency, sign-in, routing, package change and diagnostic workflows from rendering. Test failures for invalid feeds, latency calls, diagnostics and generic actions.

## 3. User experience

- [x] Display current subscription refresh counts after reopening LuCI. Expose only aggregate counts in status.
- [x] Distinguish active routing, fresh verification and failed probes on Overview.
- [x] Verify mobile navigation, RTL arrow keys, Home and End, focus and subscription drafts during polling with `sh tests/browser-smoke.sh`. This uses Firefox at 390 × 844 with simulated LuCI services.
- [x] Bundle a Persian fallback catalog, prefer LuCI translations and test English and Persian in mobile Firefox.
- [ ] Review remaining runtime messages and verify translation coverage with installed LuCI.
- [x] Restore cancellation controls for ongoing jobs and display final counts after reload.
- [x] Filter by subscription, favorite and transport, scope bulk operations to visible results and display diagnostic service states.

## 4. Advanced functionality

- [x] Try a second independent HTTPS destination before counting a failed probe round.
- [ ] Verify public HTTPS through an isolated test tunnel. Exercise loss of either endpoint and both together before adding ranked fallback servers.
- [x] Validate raw backup paths and archive structure without extracting files.
- [x] Stage settings, validate content and Xray, and test restore rollback after injected failures.
- [x] Share staged signed Vasle installation and rollback between CLI and LuCI using the packaged installer. Keep Xray updates and subscriptions independent.
- [ ] Verify package authorization and job completion with real rpcd, LuCI and signed release packages.
- [x] Measure Xray proxy outbound bytes separately from WAN totals. Verify nonzero upload and download through an isolated OpenWrt loopback SOCKS hop.
- [ ] Verify traffic policies and counters with independent IPv4 and IPv6 LAN and WAN endpoints.
