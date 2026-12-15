# Networking and DNS status

## Resolving an Xray server name

When you select a profile, connect or run Real Delay, Vasle resolves the server name before building the outbound. It asks the WAN nameservers in `/tmp/resolv.conf.d/resolv.conf.auto`, then additional nameservers in `/etc/resolv.conf`. If both lists are empty it tries local DNS at `127.0.0.1`. No public bootstrap resolver is hardcoded. These router-originated lookups may reach the configured resolvers before a tunnel exists, even with strict LAN DNS enabled.

Vasle asks for both A and AAAA records and prefers IPv4 within each answer. It keeps the original TLS server name. IPv6-only endpoints still need a working IPv6 route. If resolution fails, the current selection stays in place. A running Xray uses the resolved address until the next selection or connection. A process restart alone reuses the saved configuration.

## Optional LAN protection

Use **Settings → LAN protection and recovery** while disconnected. All options default to off. Save, connect and check **LAN protection** on Overview. The separate `inet vasle_guard` table is installed during activation after Xray readiness checks. It survives removal of the TProxy rules during a crash, restart or server change. **Disconnect** releases the guard. If activation fails with protection armed, use **Disconnect** to return to direct traffic. The CLI uses the same provider operation.

- **LAN kill switch** drops packets forwarded from the selected LAN to public destinations. Router-originated traffic, administration of the router, private and special destination ranges, and other LANs are outside its scope. Direct public DNS from LAN clients is also blocked while the switch is armed. DNS forwarded by the router itself can still leave directly unless clients use strict LAN DNS.
- **Strict LAN DNS** sends LAN queries through Xray even when clients use the router as their DNS server. The guard blocks fallback to direct DNS until explicit disconnect.
- **Monitor Xray and recover** adds a tagged one-minute cron job. While Xray is selected and enabled, Vasle requests `https://connectivitycheck.gstatic.com/generate_204` through a fixed loopback forward on port 19091. The endpoint sees the VPN exit address. A blocked endpoint or incorrect router clock can cause false failures. After three consecutive failures Vasle attempts recovery, with at least five minutes between attempts for the selected server. Unverified routing state requires operator attention.
- **Fallback server** is optional. Only the chosen profile may replace the active selection. Vasle probes the replacement and attempts to restore the previous selection if the probe fails. A successful replacement stays selected. With no alternative, recovery restarts Xray. The monitor does not switch Firefox VPN.

Protection is session-scoped. It cannot cover early boot, a full external ruleset flush, or packets bypassing the kernel forwarding path. Disable flow offloading before relying on forwarded packet filtering. The presence of an owned table alone cannot prove end-to-end privacy.

## LAN DNS in this checkout

The published v0.1.0 installer still uses the old rules, which bypass DNS by default and block queries to the router in strict mode. The following behavior requires the updated package and a fresh connection.

Both modes intercept TCP and UDP destination port 53 on the configured LAN before the local and private address exclusions. Clients can keep the DNS address supplied by DHCP.

- **Off** preserves public resolver destinations and uses the ordinary Xray routing rules, including custom routes. For destinations classified as `geoip:private`, such as a typical router address, Xray relays the original request to Cloudflare at `1.1.1.1:53` through the selected proxy. This avoids asking the VPN exit to reach the LAN resolver.
- **On** sends all intercepted DNS to Xray’s DNS outbound before custom routes. Xray resolves address records using its built-in resolver and sends other record types through the same proxy. Both use `1.1.1.1:53`. Strict mode overrides saved Xray DNS settings while connected. The guard clears the Vasle mark before interception and drops queries that did not receive the mark. It also blocks direct forwarding of port 53.

In both modes local-only names may fail and queries for those names may reach a public resolver. The exit-to-resolver leg uses ordinary DNS. Vasle leaves dnsmasq and DHCP configuration untouched. Router-originated queries, same-subnet traffic that never reaches the router, DoH, DoT and DoQ are outside this port-based DNS policy. The selected proxy must support UDP for UDP DNS.

## Current helper behavior

The provider lifecycle calls a Vasle-owned helper that manages the dedicated `inet vasle` and optional `inet vasle_guard` nftables tables and the policy rules/routes it records under `/var/run/vasle`. It limits interception to one configured/detected LAN interface, TCP and UDP traffic, and the configured TProxy port. It bypasses local and special/private destinations after intercepting LAN DNS. It validates the Xray readiness marker and config before applying rules; it does not flush firewall4 or unrelated nftables state. A private lock serializes the helper's network mutations.

Router-originated traffic stays direct by default. LAN requests to a VPN endpoint are not explicitly excluded. In an offline OpenWrt 25.12.6 x86-64 VM, a virtual LAN client reached the proxy DNS fixture over IPv4 and IPv6. Tests covered a firewall reload, strict DNS blocking and kill-switch enforcement during an Xray crash, procd respawn and explicit disconnect. Physical WAN changes, multi-LAN routing and remote management continuity remain unverified.

The Xray runner starts routing after publishing its validated readiness marker. RPC startup and restart wait for active routing so they do not compete with the runner for the network lock. Explicit disconnect allows up to ten one-second waits for a verified helper to finish cleanup before releasing protection. A real reboot with working external connectivity remains unverified.

Before each route or policy-rule mutation, the helper durably records a `pending=` operation in its private ownership file. Cleanup and the next start reconcile only the exact pending Vasle artifact. Host mocks cover failures immediately after route/rule commands. Power loss, filesystem durability, and kernel behavior still need isolated OpenWrt verification.

`network status` is read-only and reports `active`, `inactive`, `transitioning`, or `unhealthy`. `active` requires the owned nft table, valid state, expected IPv4/IPv6 routes and rules, selected server, and ready Xray process/config digest to agree. Cleanup code must verify `inactive` before stopping managed Xray. The Xray init wrapper uses OpenWrt's procd helpers directly so it can skip `procd_kill` when `stop_service` cannot remove and verify Vasle-owned routing; host tests cover this branch, but the init behavior still needs an OpenWrt target test.

## Monitored recovery

With Xray monitoring enabled, Vasle checks for an HTTPS 204 response from `connectivitycheck.gstatic.com`, then tries `cp.cloudflare.com` only if the first check fails. Each has a dedicated Xray loopback listener and a three-second timeout. Reconnect after upgrading to generate both listeners. Three consecutive rounds where neither endpoint succeeds trigger recovery, with a five-minute cooldown between attempts for the same session.

After restarting Xray or routing, or restoring the original server after a failed fallback, Vasle checks the tunnel again. “Tunnel verified” means the probe succeeded through Xray. LAN forwarding and client DNS still need separate checks. “Tunnel probe failed” means the service or selection was restored but the probe did not succeed.

## Ownership and safety rules

A release must install and remove only Vasle-owned firewall tables/chains, marks, routing rules/tables, service hooks, and DNS changes. It must preserve unrelated firewall and dnsmasq settings. It must detect conflicts without silently disabling another proxy or VPN. On disable/uninstall it must remove its own interception and restore only values that are still the values Vasle wrote.

The helper does not edit dnsmasq. Router-originated Xray connections bypass interception, including when the router traffic option is enabled; LAN requests to the VPN endpoint itself may still enter TProxy. No DNS leak-prevention guarantee is made. Stop sets the managed `enabled` flag off before cleanup so new triggers do not reactivate interception. If cleanup fails, the Xray init stop refuses to remove the procd service instance, and the runner retains Xray until cleanup succeeds. This has only been verified with host mocks; exact target procd behavior and hardware recovery remain release blockers.

## Router traffic

Enable **Route router traffic through Xray** under Vasle **Settings → Router traffic**, and click **Save & apply router traffic**. Active routing reloads immediately. When disconnected, the preference takes effect at the next connection. Then commands such as `curl https://ifconfig.io` use the active Xray routing rules. The setting is off by default. It covers outbound TCP and UDP for IPv4 and IPv6. Local, private, and multicast destinations, replies to inbound connections, and DNS on port 53 bypass the proxy. ICMP remains direct.

Vasle marks eligible packets in its nftables output chain and uses its existing loopback policy routes and TProxy listener. Xray runs with a dedicated socket group that bypasses the output chain. Vasle verifies the live Xray process group before enabling router traffic. The offline VM verified the socket group and Real Delay while router proxying was active. Public egress remains unverified.
