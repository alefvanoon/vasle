# Networking and DNS status

## Optional LAN protection

Use **Settings → LAN protection and recovery** while disconnected. All options default to off. Save, connect and check **LAN protection** on Overview. The separate `inet vasle_guard` table is installed during activation after Xray readiness checks. It survives removal of the TProxy rules during a crash, restart or server change. **Disconnect** releases the guard. If activation fails with protection armed, use **Disconnect** to return to direct traffic. The CLI uses the same provider operation.

- **LAN kill switch** drops packets forwarded from the selected LAN to public destinations. Router-originated traffic, administration of the router, private and special destination ranges, and other LANs are outside its scope. Direct public DNS from LAN clients is also blocked while the switch is armed. DNS forwarded by the router itself can still leave directly unless clients use strict LAN DNS.
- **Strict LAN DNS** requires public DNS server addresses configured on the clients. Set those first. Vasle sends TCP and UDP port 53 to Xray and puts a proxy rule ahead of custom direct routes. Queries to the router and private resolvers are blocked, so local names and the typical DHCP-provided router resolver will stop working. Direct forwarding of port 53 remains blocked during service failure. Same-subnet traffic that never traverses this router, encrypted resolver protocols, Xray bootstrap, and router DNS are outside this policy.
- **Monitor Xray and recover** adds a tagged one-minute cron job. While Xray is selected and enabled, Vasle requests `https://connectivitycheck.gstatic.com/generate_204` through a fixed loopback forward on port 19091. The endpoint sees the VPN exit address. A blocked endpoint or incorrect router clock can cause false failures. After three consecutive failures Vasle attempts recovery, with at least five minutes between attempts for the selected server. Unverified routing state requires operator attention.
- **Fallback server** is optional. Only the chosen profile may replace the active selection. Vasle probes the replacement and attempts to restore the previous selection if the probe fails. A successful replacement stays selected. With no alternative, recovery restarts Xray. The monitor does not switch Firefox VPN.

Protection is session-scoped. It cannot cover early boot, a full external ruleset flush, or packets bypassing the kernel forwarding path. Disable flow offloading before relying on forwarded packet filtering. The presence of an owned table alone cannot prove end-to-end privacy.

## Current helper behavior

The provider lifecycle calls a Vasle-owned helper that manages the dedicated `inet vasle` and optional `inet vasle_guard` nftables tables and the policy rules/routes it records under `/var/run/vasle`. It limits interception to one configured/detected LAN interface, TCP and UDP traffic, and the configured TProxy port. It returns local and special/private address ranges directly and leaves TCP/UDP port 53 outside interception by default. It validates the Xray readiness marker and config before applying rules; it does not flush firewall4 or unrelated nftables state. A private lock serializes the helper's network mutations.

LAN DNS bypasses Xray unless strict LAN DNS is enabled. Router-originated traffic stays direct by default. IPv6 behavior depends on installed kernel support and has not been verified. LAN requests to a VPN endpoint are not explicitly excluded. Firewall reload, interface restart, multi-LAN, management access, and fail-open/fail-closed behavior have not been verified on OpenWrt. Do not treat host mocks as proof that TProxy works on a given kernel.

At boot, the Xray runner now retries the Vasle network helper after publishing its validated readiness marker. The helper is also attempted by the ordered init service; this removes the known asynchronous procd startup race in host logic, but a real reboot test is still required.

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

Vasle marks eligible packets in its nftables output chain and uses its existing loopback policy routes and TProxy listener. Xray runs with a dedicated socket group that bypasses the output chain. Vasle verifies the live Xray process group before enabling router traffic. The exact OpenWrt kernel and procd behavior still needs isolated runtime verification.
