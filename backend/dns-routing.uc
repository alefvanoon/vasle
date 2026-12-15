function validDohEndpoint(value) {
	if (!validSubscriptionUrl(value) || match(value, /[?#]/))
		return false;
	let result = match(value, /^https:\/\/([A-Za-z0-9.-]+)(:([0-9]{1,5}))?(\/[^ ]*)?$/);
	if (!result || !validDnsHost(result[1]))
		return false;
	return !result[3] || (+result[3] >= 1 && +result[3] <= 65535);
}

function parseDnsHostPort(value, defaultPort) {
	let host = null, port = defaultPort || 53, uriHost = null;
	let result = match(value, /^\[([A-Fa-f0-9:]+)\](:([0-9]{1,5}))?$/);
	if (result) {
		host = result[1];
		uriHost = `[${host}]`;
		if (result[3]) port = +result[3];
	}
	else {
		result = match(value, /^([A-Za-z0-9.-]+)(:([0-9]{1,5}))?$/);
		if (!result)
			return null;
		host = result[1];
		uriHost = host;
		if (result[3]) port = +result[3];
	}
	if (!validDnsHost(host) || port < 1 || port > 65535)
		return null;
	return { address: host, uriHost, port };
}

function parseCsv(value, pattern, limit) {
	if (type(value) != 'string' || length(value) > 1024)
		return null;
	let values = [], seen = {};
	for (let item in split(value, ',')) {
		item = trim(item);
		if (!length(item))
			continue;
		if (length(item) > 256 || !match(item, pattern))
			return null;
		let key = lc(item);
		if (!exists(seen, key)) {
			seen[key] = true;
			push(values, item);
		}
		if (length(values) > limit)
			return null;
	}
	return values;
}

function validPortSelector(value) {
	if (type(value) != 'string' || !length(value) || length(value) > 128)
		return false;
	for (let item in split(value, ',')) {
		let part = trim(item), range = split(part, '-');
		if (length(range) < 1 || length(range) > 2)
			return false;
		for (let number in range)
			if (!match(number, /^[0-9]{1,5}$/) || +number < 1 || +number > 65535)
				return false;
		if (length(range) == 2 && +range[0] > +range[1])
			return false;
	}
	return true;
}

function parseRoutingDomains(value) {
	return parseCsv(value, /^(domain|full|geosite):[A-Za-z0-9._@*-]+$|^regexp:[A-Za-z0-9._\\*^$|()+?-]+$|^[A-Za-z0-9._@*-]+$/, 64);
}

function validRouteTarget(config, tag) {
	if (tag == 'vasle-dns' || type(tag) != 'string' || !match(tag, /^[A-Za-z0-9._-]{1,64}$/))
		return false;
	for (let outbound in config.outbounds)
		if (outbound.tag == tag)
			return true;
	return false;
}

function normalizeXrayOptions(input, config) {
	if (type(input) != 'object' || type(input.dns) != 'object' || type(input.routing) != 'object')
		return { error: 'DNS and routing settings are required' };
	let mode = input.dns.mode || 'current';
	if (!(mode in [ 'current', 'udp', 'tcp', 'tcp-local', 'doh', 'doh-local', 'doq-local' ]))
		return { error: 'Choose a supported DNS transport' };
	let queryStrategy = input.dns.queryStrategy || 'current';
	if (!(queryStrategy in [ 'current', 'UseIP', 'UseIPv4', 'UseIPv6', 'UseSystem' ]))
		return { error: 'Choose a valid DNS query strategy' };
	let servers = [], seenServers = {};
	let rawServers = input.dns.servers;
	if (type(rawServers) == 'string')
		rawServers = split(rawServers, '\n');
	if (type(rawServers) != 'array')
		return { error: 'DNS servers must be entered one per line' };
	for (let raw in rawServers) {
		if (type(raw) != 'string')
			return { error: 'DNS server entries must be text' };
		let value = trim(raw);
		if (!length(value))
			continue;
		if (length(value) > 512 || length(servers) >= 6)
			return { error: 'Enter at most six DNS servers, each no longer than 512 characters' };
		if (mode in [ 'doh', 'doh-local' ]) {
			if (!validDohEndpoint(value))
				return { error: 'DoH servers must be HTTPS URLs without a query string or fragment' };
		}
		else if (mode in [ 'udp', 'tcp', 'tcp-local' ] && !parseDnsHostPort(value))
			return { error: 'UDP and TCP DNS servers must be an IP address or hostname, optionally followed by :port' };
		else if (mode == 'doq-local' && !parseDnsHostPort(value, 853))
			return { error: 'DoQ servers must be an IP address or hostname, optionally followed by :port' };
		let key = lc(value);
		if (!exists(seenServers, key)) {
			seenServers[key] = true;
			push(servers, value);
		}
	}
	if (mode != 'current' && !length(servers))
		return { error: 'Enter at least one DNS server for the selected transport' };
	let strategy = input.routing.domainStrategy || 'current';
	if (!(strategy in [ 'current', 'AsIs', 'IPIfNonMatch', 'IPOnDemand' ]))
		return { error: 'Choose a valid routing domain strategy' };
	if (type(input.routing.rules) != 'array' || length(input.routing.rules) > 64)
		return { error: 'Routing rules must be a list of at most 64 entries' };
	let rules = [];
	for (let raw in input.routing.rules) {
		if (type(raw) != 'object')
			return { error: 'A routing rule is invalid' };
		let domains = parseCsv(raw.domain || '', /^(domain|full|geosite):[A-Za-z0-9._@*-]+$|^[A-Za-z0-9._@*-]+$/, 64);
		let ips = parseCsv(raw.ip || '', /^(geoip:[A-Za-z0-9_-]+|!?[A-Fa-f0-9:.]+(\/[0-9]{1,3})?)$/, 64);
		if (domains == null || ips == null)
			return { error: 'Use plain domains or domain:, full:, geosite: values; IP rules accept IP, CIDR, and geoip: values' };
		for (let item in ips) {
			if (match(item, /^geoip:/)) continue;
			let cidr = split(item, '/');
			let address = replace(cidr[0], /^!/, '');
			if (length(cidr) == 2 && +cidr[1] > (index(address, ':') >= 0 ? 128 : 32))
				return { error: 'An IP rule has an invalid CIDR prefix' };
		}
		let port = raw.port == null ? '' : (type(raw.port) == 'string' ? trim(raw.port) : 'invalid');
		if (length(port) && !validPortSelector(port))
			return { error: 'Port rules must be comma-separated ports or ranges from 1 to 65535' };
		let network = raw.network || '';
		if (!(network in [ '', 'tcp', 'udp', 'tcp,udp' ]))
			return { error: 'Network rules must be TCP, UDP, or TCP and UDP' };
		let outboundTag = raw.outboundTag || '';
		if (!validRouteTarget(config, outboundTag))
			return { error: 'Choose an outbound that exists in the current Xray config' };
		if (!length(domains) && !length(ips) && !length(port) && !length(network))
			return { error: 'Each routing rule needs at least one match field' };
		push(rules, {
			domain: join(',', domains), ip: join(',', ips), port,
			network, outboundTag
		});
	}
	return {
		dns: { mode, servers, queryStrategy },
		routing: { domainStrategy: strategy, rules }
	};
}

function xrayDnsServers(options) {
	let result = [];
	for (let value in options.dns.servers || []) {
		if (options.dns.mode in [ 'doh', 'doh-local' ]) {
			push(result, options.dns.mode == 'doh-local' ? replace(value, /^https:\/\//, 'https+local://') : value);
			continue;
		}
		let server = parseDnsHostPort(value, options.dns.mode == 'doq-local' ? 853 : 53);
		if (options.dns.mode in [ 'tcp', 'tcp-local' ])
			push(result, `${options.dns.mode == 'tcp-local' ? 'tcp+local' : 'tcp'}://${server.uriHost}:${server.port}`);
		else if (options.dns.mode == 'doq-local')
			push(result, `quic+local://${server.uriHost}:${server.port}`);
		else
			push(result, { address: server.address, port: server.port });
	}
	return result;
}

function protectedRoutingRule(rule) {
	if (rule.outboundTag in [ 'dns-out', 'vasle-dns' ] || (type(rule.inboundTag) == 'array' && rule.inboundTag[0] == 'vasle-dns-upstream'))
		return true;
	if ((rule.network == 'udp' || rule.network == 'tcp,udp') && (rule.port == 53 || rule.port == '53'))
		return true;
	if (rule.outboundTag != 'direct' || type(rule.ip) != 'array')
		return false;
	for (let item in rule.ip)
		if (lc(item) in [ 'geoip:private', '127.0.0.0/8', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '::1/128', 'fc00::/7', 'fe80::/10' ])
			return true;
	return false;
}

function xrayCustomRoutingRule(source) {
	let rule = { type: 'field', outboundTag: source.outboundTag };
	let domains = split(source.domain || '', ',');
	let ips = split(source.ip || '', ',');
	if (length(domains) && length(domains[0])) rule.domain = domains;
	if (length(ips) && length(ips[0])) rule.ip = ips;
	if (length(source.port || '')) rule.port = source.port;
	if (length(source.network || '')) rule.network = source.network;
	return rule;
}

function protectionRules(cfg) {
	let rules = [];
	if (cfg.monitor)
		push(rules, { type: 'field', inboundTag: [ 'vasle-health', 'vasle-health-secondary' ], outboundTag: 'proxy' });
	if (cfg.strict_dns) {
		push(rules, { type: 'field', inboundTag: [ 'vasle-transparent' ], network: 'tcp,udp', port: '53', outboundTag: 'vasle-dns' });
		push(rules, { type: 'field', inboundTag: [ 'vasle-dns-upstream' ], outboundTag: 'proxy' });
	}
	else {
		push(rules, { type: 'field', inboundTag: [ 'vasle-transparent' ], network: 'tcp,udp', port: '53', ip: [ 'geoip:private' ], outboundTag: 'vasle-dns' });
	}
	return rules;
}

function probeTargets() {
	return [
		{ tag: 'vasle-health', host: 'connectivitycheck.gstatic.com', port: 19091 },
		{ tag: 'vasle-health-secondary', host: 'cp.cloudflare.com', port: 19094 }
	];
}

function applyProtection(candidate) {
	let cfg = settings();
	if (cfg.tunnel_stats && (!candidate.api || candidate.api.tag == 'vasle-stats')) {
		candidate.api = { tag: 'vasle-stats', listen: '127.0.0.1:19095', services: [ 'StatsService' ] };
		candidate.stats = candidate.stats || {};
		candidate.policy = candidate.policy || {};
		let policy = candidate.policy.system || {};
		policy.statsOutboundUplink = true;
		policy.statsOutboundDownlink = true;
		candidate.policy.system = policy;
	} else if (!cfg.tunnel_stats && candidate.api?.tag == 'vasle-stats') {
		delete candidate.api;
		delete candidate.policy.system.statsOutboundUplink;
		delete candidate.policy.system.statsOutboundDownlink;
	}
	let targets = probeTargets();
	let tags = map(targets, t => t.tag);
	let inbounds = filter(candidate.inbounds || [], inbound => !(inbound.tag in tags));
	if (cfg.monitor)
		for (let target in targets)
			push(inbounds, {
				tag: target.tag, listen: '127.0.0.1', port: target.port, protocol: 'dokodemo-door',
				settings: { address: target.host, port: 443, network: 'tcp' }
			});
	candidate.inbounds = inbounds;
	// applyXrayOptions rebuilds the saved DNS baseline before each activation.
	let resolver = '1.1.1.1';
	candidate.outbounds = filter(candidate.outbounds || [], o => o.tag != 'vasle-dns');
	if (cfg.strict_dns) {
		// Avoid system and +local resolvers. Route Xray lookups through the
		// tagged rule and chain other record types through the same proxy.
		candidate.dns = { tag: 'vasle-dns-upstream', servers: [ resolver ] };
		push(candidate.outbounds, {
			tag: 'vasle-dns', protocol: 'dns',
			settings: { address: resolver, port: 53, nonIPQuery: 'skip' },
			streamSettings: { sockopt: { dialerProxy: 'proxy' } }
		});
	}
	else {
		// A private destination such as the DHCP router cannot be reached at
		// the exit. Relay the original DNS message without resolving it here.
		push(candidate.outbounds, {
			tag: 'vasle-dns', protocol: 'freedom',
			settings: { redirect: `${resolver}:53` },
			streamSettings: { sockopt: { dialerProxy: 'proxy' } }
		});
	}
	let reserved = protectionRules({ monitor: true, strict_dns: true });
	push(reserved, protectionRules({ strict_dns: false })[0]);
	push(reserved, { type: 'field', inboundTag: [ 'vasle-transparent' ], network: 'tcp,udp', port: '53', outboundTag: 'proxy' });
	push(reserved, { type: 'field', inboundTag: [ 'vasle-health' ], outboundTag: 'proxy' });
	let managed = map(reserved, r => sprintf('%J', r));
	let rules = protectionRules(cfg);
	for (let rule in candidate.routing?.rules || []) {
		if (!(sprintf('%J', rule) in managed))
			push(rules, rule);
	}
	candidate.routing = candidate.routing || {};
	candidate.routing.rules = rules;
}

function applyXrayOptions(candidate, data) {
	if (!data.xray_baseline?.captured || !data.xray_options)
		return;
	let baseline = data.xray_baseline;
	let options = data.xray_options;
	let dns = cloneJson(baseline.dns || {});
	if (options.dns.mode != 'current')
		dns.servers = xrayDnsServers(options);
	if (options.dns.queryStrategy != 'current')
		dns.queryStrategy = options.dns.queryStrategy;
	candidate.dns = dns;
	let routing = cloneJson(baseline.routing || {});
	let originalRules = type(routing.rules) == 'array' ? routing.rules : [];
	for (let override in options.routing.ruleOverrides || [])
		if (type(override.index) == 'int' && override.index >= 0 && override.index < length(originalRules) && type(override.rule) == 'object')
			originalRules[override.index] = cloneJson(override.rule);
	if (!length(options.routing.rules || []) && options.routing.domainStrategy == 'current') {
		candidate.routing = routing;
		return;
	}
	let protectedRules = [], existingRules = [];
	for (let rule in originalRules)
		push(protectedRoutingRule(rule) ? protectedRules : existingRules, rule);
	let customRules = [];
	for (let source in options.routing.rules || []) {
		push(customRules, xrayCustomRoutingRule(source));
	}
	let mergedRules = [];
	for (let rule in protectedRules) push(mergedRules, rule);
	for (let rule in customRules) push(mergedRules, rule);
	for (let rule in existingRules) push(mergedRules, rule);
	routing.rules = mergedRules;
	if (options.routing.domainStrategy != 'current')
		routing.domainStrategy = options.routing.domainStrategy;
	candidate.routing = routing;
}

function outboundTags(config) {
	let tags = [], seen = {};
	for (let outbound in config.outbounds || []) {
		let tag = outbound.tag;
		if (tag != 'vasle-dns' && type(tag) == 'string' && match(tag, /^[A-Za-z0-9._-]{1,64}$/) && !exists(seen, tag)) {
			seen[tag] = true;
			push(tags, tag);
		}
	}
	return tags;
}

function publicRoutingRule(rule) {
	let result = {};
	for (let key in [ 'type', 'domain', 'ip', 'port', 'network', 'protocol', 'inboundTag', 'source', 'user', 'attrs', 'outboundTag', 'balancerTag' ])
		if (exists(rule, key))
			result[key] = rule[key];
	return result;
}

function publicRouting(routing, data) {
	let rules = [], options = data.xray_options || defaultXrayOptions();
	let baseline = data.xray_baseline?.captured ? cloneJson(data.xray_baseline.routing?.rules || []) : cloneJson(routing?.rules || []);
	for (let override in options.routing?.ruleOverrides || [])
		if (type(override.index) == 'int' && override.index >= 0 && override.index < length(baseline) && type(override.rule) == 'object')
			baseline[override.index] = cloneJson(override.rule);
	let expected = [];
	for (let rule in protectionRules(settings()))
		push(expected, { rule, baselineIndex: null });
	let custom = options.routing?.rules || [];
	if (!length(custom) && options.routing?.domainStrategy == 'current') {
		for (let i = 0; i < length(baseline); i++)
			push(expected, { rule: baseline[i], baselineIndex: i });
	}
	else {
		for (let i = 0; i < length(baseline); i++)
			if (protectedRoutingRule(baseline[i]))
				push(expected, { rule: baseline[i], baselineIndex: i });
		for (let source in custom)
			push(expected, { rule: xrayCustomRoutingRule(source), baselineIndex: null });
		for (let i = 0; i < length(baseline); i++)
			if (!protectedRoutingRule(baseline[i]))
				push(expected, { rule: baseline[i], baselineIndex: i });
	}
	let matchesExpected = length(routing?.rules || []) == length(expected);
	if (matchesExpected)
		for (let i = 0; i < length(expected); i++)
			if (sprintf('%J', expected[i].rule) != sprintf('%J', routing.rules[i]))
				matchesExpected = false;
	for (let i = 0; i < length(routing?.rules || []); i++) {
		let rule = routing.rules[i], mapped = expected[i];
		let baselineIndex = mapped && sprintf('%J', mapped.rule) == sprintf('%J', rule) ? mapped.baselineIndex : null;
		let item = publicRoutingRule(rule);
		item.baselineIndex = baselineIndex;
		item.editable = matchesExpected && baselineIndex != null && !protectedRoutingRule(rule) && !!rule.outboundTag && !rule.balancerTag;
		item.protected = protectedRoutingRule(rule);
		push(rules, item);
	}
	return { domainStrategy: routing?.domainStrategy || 'AsIs', rules };
}

function noSecretServer(server) {
	let result = {};
	for (let key in [ 'id', 'subscription_id', 'name', 'protocol', 'address', 'port', 'network', 'security', 'latency', 'availability', 'favorite', 'selected', 'host', 'path', 'serverName', 'serviceName', 'fingerprint', 'flow', 'updated_at' ])
		if (exists(server, key))
			result[key] = server[key];
	return result;
}

function publicData(data) {
	let subscriptions = [];
	let servers = [];
	for (let item in data.subscriptions)
		push(subscriptions, {
			id: item.id,
			name: item.name,
			enabled: item.enabled,
			updated_at: item.updated_at,
			server_count: length(filter(data.servers, server => server.subscription_id == item.id)),
			has_url: !!item.url
		});
	for (let server in data.servers)
		push(servers, noSecretServer(server));
	let current = xrayConfig();
	return {
		subscriptions, servers, selected_server: data.selected_server,
		xray_options: data.xray_options || defaultXrayOptions(),
		active_routing: current ? publicRouting(current.config.routing, data) : { domainStrategy: null, rules: [] },
		outbound_tags: current ? outboundTags(current.config) : []
	};
}
