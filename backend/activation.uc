function outboundFor(server) {
	let endpoint = resolveServerAddress(server.address);
	if (!endpoint)
		return { error: 'Could not resolve the Xray server hostname using the router WAN DNS' };

	let user;
	if (server.protocol == 'vless') {
		user = { id: server.userId, encryption: 'none' };
		if (server.flow)
			user.flow = server.flow;
	}
	else {
		user = { id: server.userId, alterId: +(server.alterId || 0), security: server.cipher || 'auto' };
	}
	let stream = { network: server.network == 'h2' ? 'http' : server.network, security: server.security };
	if (server.security == 'tls') {
		stream.tlsSettings = { serverName: server.serverName || server.host || server.address, allowInsecure: false };
		if (server.fingerprint)
			stream.tlsSettings.fingerprint = server.fingerprint;
		if (server.alpn)
			stream.tlsSettings.alpn = split(server.alpn, ',');
	}
	if (server.security == 'reality')
		stream.realitySettings = {
			serverName: server.serverName || '', fingerprint: server.fingerprint || 'chrome',
			publicKey: server.publicKey, shortId: server.shortId || '', spiderX: server.spiderX || ''
		};
	switch (server.network) {
	case 'httpupgrade':
		stream.httpupgradeSettings = { path: server.path || '/' };
		if (server.host)
			stream.httpupgradeSettings.host = server.host;
		break;
	case 'ws':
		stream.wsSettings = { path: server.path || '/' };
		if (server.host)
			stream.wsSettings.headers = { Host: server.host };
		break;
	case 'grpc':
		stream.grpcSettings = { serviceName: server.serviceName || '' };
		if (server.host)
			stream.grpcSettings.authority = server.host;
		break;
	case 'http':
	case 'h2':
		stream.network = 'http';
		stream.httpSettings = { path: server.path || '/', host: server.host ? [ server.host ] : [] };
		break;
	case 'tcp':
		if (server.headerType == 'http')
			stream.tcpSettings = { header: { type: 'http' } };
		break;
	case 'xhttp':
		stream.xhttpSettings = { path: server.path || '/', host: server.host || '', mode: server.mode || 'auto' };
		break;
	case 'kcp':
		stream.kcpSettings = { header: { type: server.headerType || 'none' } };
		break;
	case 'quic':
		stream.quicSettings = { header: { type: server.headerType || 'none' } };
		break;
	}
	return {
		tag: 'proxy', protocol: server.protocol,
		settings: { vnext: [ { address: endpoint, port: server.port, users: [ user ] } ] },
		streamSettings: stream
	};
}

function prepareXrayBaseline(data) {
	if (!data.xray_baseline?.captured) {
		data.xray_baseline = {
			captured: true,
			dns: {},
			routing: {
				domainStrategy: 'IPIfNonMatch',
				rules: [
					{ type: 'field', ip: [ 'geoip:private' ], outboundTag: 'direct' },
					{ type: 'field', network: 'tcp,udp', outboundTag: 'proxy' }
				]
			}
		};
	}
	if (!data.xray_options)
		data.xray_options = defaultXrayOptions();
}

function defaultXrayConfig(proxy, data) {
	let c = cursor();
	let port = +(c.get('vasle', 'main', 'tproxy_port') || 12345);
	if (type(port) != 'int' || port < 1024 || port > 65535)
		return { error: 'The configured TProxy port is invalid' };
	prepareXrayBaseline(data);
	let candidate = {
		log: { loglevel: 'warning' },
		inbounds: [ {
			tag: 'vasle-transparent',
			port,
			protocol: 'dokodemo-door',
			settings: { network: 'tcp,udp', followRedirect: true },
			streamSettings: { sockopt: { tproxy: 'tproxy' } }
		} ],
		outbounds: [
			cloneJson(proxy),
			{ tag: 'direct', protocol: 'freedom' },
			{ tag: 'block', protocol: 'blackhole' }
		],
		dns: cloneJson(data.xray_baseline.dns || {}),
		routing: cloneJson(data.xray_baseline.routing || {})
	};
	applyXrayOptions(candidate, data);
	return candidate;
}

function restoreCandidate(previous, backup, routing) {
	if (!previous) {
		let stopped = stopTransparentProxy();
		if (stopped.error)
			return stopped;
		if (!unlink(X_CONFIG))
			return { error: 'Xray stopped, but the failed configuration could not be removed' };
		return { result: true };
	}
	let saved = readfile(backup);
	if (!saved || sprintf('%J', readJson(backup, null)) != sprintf('%J', previous.config) ||
	    !atomicWrite(X_CONFIG, saved) || readfile(X_CONFIG) != saved)
		return { error: 'Configuration recovery failed; inspect the last-good backup before reconnecting' };
	if (init_action('vasle-xray', 'restart') != 0 || !waitManagedXray())
		return { error: 'Previous configuration recovered, but Xray readiness could not be verified' };
	if (routing && (init_action('vasle', 'start') != 0 || !transparentState().active))
		return { error: 'Previous configuration recovered, but traffic interception could not be verified' };
	return { result: true };
}

function applyCandidate(candidate, forceRestart, selection) {
	applyProtection(candidate);
	let current = xrayConfig();
	let networkState = transparentState();
	if (networkState.partial)
		return { error: 'Vasle firewall state is inconsistent; restore networking before changing Xray' };
	if (current == null && access(X_CONFIG, 'r'))
		return { error: 'The existing Vasle Xray config is invalid or has no unique proxy outbound' };
	if (!selection && current != null && sprintf('%J', current.config) == sprintf('%J', candidate))
		return { result: true, changed: false, restarted: false };
	let serialized = sprintf('%J', candidate);
	let candidatePath = '/etc/vasle/xray-candidate.json';
	if (!atomicWrite(candidatePath, serialized))
		return { error: 'Could not write the candidate Xray config' };
	let binary = access('/usr/bin/xray', 'x') ? '/usr/bin/xray' : (access('/usr/libexec/vasle/xray', 'x') ? '/usr/libexec/vasle/xray' : null);
	if (binary == null) {
		unlink(candidatePath);
		return { error: 'Xray Core is not installed at a supported path' };
	}
	if (system(`${shellquote(binary)} run -test -c ${shellquote(candidatePath)} >/dev/null 2>&1`) != 0) {
		unlink(candidatePath);
		return { error: 'Xray rejected the candidate config; the active config was kept' };
	}
	let backup = `${BACKUP_DIR}/xray-last-good.json`;
	let hadConfig = current != null;
	if (hadConfig && system(`/bin/mkdir -p ${shellquote(BACKUP_DIR)} && /bin/cp -p ${shellquote(X_CONFIG)} ${shellquote(backup)} && /bin/chmod 600 ${shellquote(backup)}`) != 0) {
		unlink(candidatePath);
		return { error: 'Could not back up the active Xray config' };
	}
	let activeXray = serviceRunning('vasle-xray');
	let shouldRestart = activeXray || (forceRestart && settings().enabled && settings().provider != 'direct');
	if (networkState.active && shouldRestart && system('/usr/libexec/vasle/network stop >/dev/null 2>&1') != 0) {
		unlink(candidatePath);
		return { error: 'Could not safely suspend Vasle routing before the Xray change' };
	}
	if (system(`/bin/mv -f ${shellquote(candidatePath)} ${shellquote(X_CONFIG)}`) != 0) {
		unlink(candidatePath);
		if (networkState.active && (init_action('vasle', 'start') != 0 || !transparentState().active))
			return { error: 'Configuration installation failed and routing recovery could not be verified' };
		return { error: 'Could not atomically install the Xray config' };
	}
	let failure = null;
	let previousId = selection?.data?.selected_server;
	if (selection) {
		selection.data.selected_server = selection.id;
		if (!saveJson(DATA_FILE, selection.data))
			failure = 'Could not save the selected server';
	}
	if (!failure && shouldRestart && (init_action('vasle-xray', 'restart') != 0 || !waitManagedXray()))
		failure = 'Xray failed to restart';
	else if (!failure && networkState.active && shouldRestart && (init_action('vasle', 'start') != 0 || !transparentState().active))
		failure = 'Vasle routing failed after the Xray update';
	if (failure) {
		if (selection) {
			selection.data.selected_server = previousId;
			if (!saveJson(DATA_FILE, selection.data) && loadData().selected_server != previousId) {
				let stopped = stopTransparentProxy();
				return { error: failure + '; selection rollback failed. ' +
					(stopped.error || 'Interception stopped. Re-select a server before starting.') };
			}
		}
		let recovery = restoreCandidate(current, backup, networkState.active);
		if (recovery.error)
			return { error: failure + '; ' + recovery.error };
		return { error: failure + (hadConfig ? '; the previous config was restored' : '; the failed initial configuration was removed') };
	}
	return { result: true, changed: true, restarted: shouldRestart };
}

function waitManagedXray() {
	for (let attempt = 0; attempt < 8; attempt++) {
		if (serviceRunning('vasle-xray'))
			return true;
		system('/bin/sleep 1');
	}
	return false;
}

function applyOutbound(outbound, data, selection) {
	let current = xrayConfig();
	if (current == null) {
		data = data || loadData();
		let candidate = defaultXrayConfig(outbound, data);
		if (candidate.error)
			return candidate;
		if (!saveJson(DATA_FILE, data))
			return { error: 'Could not save the managed Xray baseline' };
		return applyCandidate(candidate, true, selection);
	}
	let candidate = cloneJson(current.config);
	candidate.outbounds[current.index] = outbound;
	applyXrayOptions(candidate, data || loadData());
	return applyCandidate(candidate, true, selection);
}

function saveXrayOptions(request) {
	let current = xrayConfig();
	if (current == null)
		return { error: 'The current Xray config has no unique proxy outbound' };
	let options = normalizeXrayOptions(request.args?.options, current.config);
	if (options.error)
		return options;
	let data = loadData(), previous = cloneJson(data);
	if (!data.xray_baseline?.captured) {
		data.xray_baseline = {
			captured: true,
			dns: exists(current.config, 'dns') ? cloneJson(current.config.dns) : {},
			routing: exists(current.config, 'routing') ? cloneJson(current.config.routing) : {}
		};
	}
	options.routing.ruleOverrides = request.args?.options?.routing?.restoreBaseline === true ? [] : cloneJson(data.xray_options?.routing?.ruleOverrides || []);
	data.xray_options = options;
	if (!saveJson(DATA_FILE, data))
		return { error: 'Could not save DNS and routing settings' };
	let candidate = cloneJson(current.config);
	applyXrayOptions(candidate, data);
	let result = applyCandidate(candidate, false);
	if (result.error) {
		if (!saveJson(DATA_FILE, previous))
			return { error: `${result.error}; saved settings could not be rolled back` };
		return result;
	}
	return { result: true, changed: !!result.changed, restarted: !!result.restarted };
}

function saveXrayRoutingRule(request) {
	let current = xrayConfig();
	if (current == null)
		return { error: 'The current Xray config has no unique proxy outbound' };
	let index = request.args?.index, input = request.args?.rule;
	if (type(index) != 'int' || index < 0 || type(input) != 'object')
		return { error: 'Select a valid existing Xray rule' };
	let data = loadData();
	if (data.xray_baseline?.captured) {
		let expected = cloneJson(current.config);
		applyXrayOptions(expected, data);
		applyProtection(expected);
		if (sprintf('%J', expected.routing || {}) != sprintf('%J', current.config.routing || {}))
			return { error: 'Xray routing changed outside Vasle; refresh the page before editing a rule' };
	}
	let baselineRules = data.xray_baseline?.captured ? data.xray_baseline.routing?.rules : current.config.routing?.rules;
	if (type(baselineRules) != 'array' || index >= length(baselineRules))
		return { error: 'The selected Xray rule no longer exists' };
	let original = baselineRules[index];
	if (type(original) != 'object' || protectedRoutingRule(original) || !original.outboundTag || original.balancerTag)
		return { error: 'This DNS, private-network, or balancer rule is protected from editing' };

	let domains = parseRoutingDomains(input.domain || '');
	let ips = parseCsv(input.ip || '', /^(geoip:[A-Za-z0-9_-]+|!?[A-Fa-f0-9:.]+(\/[0-9]{1,3})?)$/, 64);
	if (domains == null || ips == null)
		return { error: 'Enter valid domains, regexp: patterns, IP addresses, or CIDR ranges' };
	let port = input.port == null ? '' : (type(input.port) == 'string' ? trim(input.port) : 'invalid');
	if (length(port) && !validPortSelector(port))
		return { error: 'Ports must be comma-separated numbers or ranges from 1 to 65535' };
	let network = input.network || '';
	if (!(network in [ '', 'tcp', 'udp', 'tcp,udp' ]))
		return { error: 'Choose TCP, UDP, or TCP and UDP for the network' };
	let protocols = parseCsv(input.protocol || '', /^[A-Za-z0-9_-]+$/, 16);
	let inboundTags = parseCsv(input.inboundTag || '', /^[A-Za-z0-9._-]{1,64}$/, 16);
	if (protocols == null || inboundTags == null)
		return { error: 'Protocol and inbound tags contain invalid characters' };
	let outboundTag = input.outboundTag || '';
	if (!validRouteTarget(current.config, outboundTag))
		return { error: 'Choose an outbound that exists in the current Xray config' };
	if (!length(domains) && !length(ips) && !length(port) && !length(network) && !length(protocols) && !length(inboundTags) && !exists(original, 'source') && !exists(original, 'user') && !exists(original, 'attrs'))
		return { error: 'Keep at least one match condition in the rule' };
	let updated = {};
	let editable = [ 'domain', 'ip', 'port', 'network', 'protocol', 'inboundTag', 'outboundTag' ];
	for (let key in original)
		if (!(key in editable))
			updated[key] = original[key];
	if (length(domains)) updated.domain = domains;
	if (length(ips)) updated.ip = ips;
	if (length(port)) updated.port = port;
	if (length(network)) updated.network = network;
	if (length(protocols)) updated.protocol = protocols;
	if (length(inboundTags)) updated.inboundTag = inboundTags;
	updated.outboundTag = outboundTag;
	if (protectedRoutingRule(updated))
		return { error: 'DNS interception and private-network bypass rules remain protected' };

	let previous = cloneJson(data);
	if (!data.xray_baseline?.captured) {
		data.xray_baseline = {
			captured: true,
			dns: exists(current.config, 'dns') ? cloneJson(current.config.dns) : {},
			routing: exists(current.config, 'routing') ? cloneJson(current.config.routing) : {}
		};
		baselineRules = data.xray_baseline.routing.rules;
		original = baselineRules[index];
	}
	if (!data.xray_options)
		data.xray_options = defaultXrayOptions();
	if (type(data.xray_options.routing.ruleOverrides) != 'array')
		data.xray_options.routing.ruleOverrides = [];
	let overrides = [];
	for (let override in data.xray_options.routing.ruleOverrides)
		if (override.index != index)
			push(overrides, override);
	if (sprintf('%J', updated) != sprintf('%J', original))
		push(overrides, { index, rule: updated });
	data.xray_options.routing.ruleOverrides = overrides;
	if (!saveJson(DATA_FILE, data))
		return { error: 'Could not save the Xray routing rule' };
	let candidate = cloneJson(current.config);
	applyXrayOptions(candidate, data);
	let result = applyCandidate(candidate, false);
	if (result.error) {
		if (!saveJson(DATA_FILE, previous))
			return { error: `${result.error}; saved settings could not be rolled back` };
		return result;
	}
	return { result: true, changed: !!result.changed, restarted: !!result.restarted };
}
