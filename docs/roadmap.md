# Vasle implementation roadmap

## 1. Reliability and distribution

- [x] Preserve autostart in Make-expanded hooks and verify both boot links in offline OpenWrt.
- [x] Check tunnel health after monitored restarts and rollback.
- [ ] Install, upgrade and remove signed Vasle APK and IPK builds in disposable guests. Check settings, service links and cleanup after interrupted upgrades.
- [ ] Exercise IPv4 and IPv6 LAN clients against an isolated WAN endpoint. Verify TCP, UDP, DNS, management access, kill switch, firewall reload, reboot and WAN recovery.
- [ ] Resolve historical privacy, publisher trust and license decisions before publication. Keep VERSION authoritative.

## 2. Architecture

- [x] Separate session-specific tunnel verification from routing and process status.
- [ ] Extract storage, validation, subscriptions, provider transitions and recovery into Ucode modules one at a time. Exercise the packaged RPC plugin after each extraction.
- [ ] Separate LuCI page rendering from actions. Standardize RPC errors and serialize conflicting service operations. Test competing requests and interruption.

## 3. User experience

- [x] Display current subscription refresh counts after reopening LuCI. Expose only aggregate counts in status.
- [x] Distinguish active routing, fresh verification and failed probes on Overview.
- [ ] Complete mobile and RTL layouts, localization, diagnostics and server filtering. Verify keyboard navigation and preserved form drafts during polling.
- [ ] Restore cancellation controls for ongoing jobs and display final results after reload.

## 4. Advanced functionality

- [x] Try a second independent HTTPS destination before counting a failed probe round.
- [ ] Verify public HTTPS through an isolated test tunnel. Exercise loss of either endpoint and both together before adding ranked fallback servers.
- [ ] Validate archive paths before restore, stage settings, validate Xray and test rollback after injected failures.
- [ ] Share signed installation and rollback between CLI and LuCI. Keep app updates, Xray updates and subscriptions independent.
- [ ] Add per-tunnel traffic measurements and policy controls with isolated egress tests. Label WAN totals separately.
