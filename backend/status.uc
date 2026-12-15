function redact(text) {
	let safeLines = [], privateKeyBlock = false;
	for (let line in split(text, '\n')) {
		if (privateKeyBlock) {
			if (match(line, /-----END [^-]*PRIVATE KEY-----/i))
				privateKeyBlock = false;
			continue;
		}

		if (match(line, /-----BEGIN [^-]*PRIVATE KEY-----/i)) {
			privateKeyBlock = true;
			push(safeLines, '[REDACTED PRIVATE KEY BLOCK]');
			continue;
		}

		if (match(line, SENSITIVE_LOG_LINE)) {
			push(safeLines, '[REDACTED SENSITIVE LOG ENTRY]');
			continue;
		}

		line = replace(line, /(vless|vmess):\/\/[^\s]+/ig, '$1://[REDACTED]');
		line = replace(line, /https?:\/\/[^\s]+/ig, '[URL REDACTED]');
		line = replace(line, /[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}/ig, '[ID REDACTED]');
		push(safeLines, line);
	}

	return join('\n', safeLines);
}

function armanRequest(method, path, body) {
	if (!armanAvailable())
		return { error: 'Arman VPN core is not installed' };
	let token = trim(readfile(ARMAN_TOKEN) || '');
	if (!length(token) || length(token) > 256)
		return { error: 'Arman VPN local API token is unavailable' };
	if (!match(path, /^\/api\/[A-Za-z0-9_/?=&.-]+$/) || !(method in [ 'GET', 'POST', 'DELETE' ]))
		return { error: 'Invalid Arman VPN API request' };
	let config = `header = ${curlConfigQuote(`X-Local-Token: ${token}`)}\nheader = "Content-Type: application/json"\nrequest = ${curlConfigQuote(method)}\nurl = ${curlConfigQuote(`http://127.0.0.1:10820${path}`)}\n`;
	if (method != 'GET')
		config += `data = ${curlConfigQuote(sprintf('%J', body || {}))}\n`;
	let tempPath = writePrivateTemp(config, 'arman-request');
	if (!tempPath)
		return { error: 'Could not create a private Firefox VPN request' };
	let response = readCommand(`/usr/bin/curl --silent --show-error --fail --max-time ${RPC_TIMEOUT} --config ${shellquote(tempPath)} 2>/dev/null`);
	unlink(tempPath);
	if (!length(response))
		return { error: 'Arman VPN did not return a response' };
	try {
		return json(response);
	}
	catch (e) {
		return { error: 'Arman VPN returned invalid JSON' };
	}
}

function tunnelCounters(output) {
	let response;
	try { response = json(output); } catch (e) { return null; }
	if (type(response?.stat) != 'array') return null;
	let result = {};
	for (let counter in response.stat) {
		let key = counter.name == 'outbound>>>proxy>>>traffic>>>uplink' ? 'upload' :
			counter.name == 'outbound>>>proxy>>>traffic>>>downlink' ? 'download' : null;
		if (!key) continue;
		let value = counter.value ?? 0;
		if (exists(result, key) || !match('' + value, /^[0-9]{1,16}$/) || +value > 9007199254740991) return null;
		result[key] = +value;
	}
	return exists(result, 'upload') && exists(result, 'download') ? result : null;
}

function status() {
	let data = loadData();
	let cfg = settings();
	let proxy = transparentState();
	let counters = null;
	if (cfg.tunnel_stats && cfg.provider == 'xray' && proxy.active && managedXrayRunning() &&
	    readJson(X_CONFIG, {})?.api?.tag == 'vasle-stats')
		counters = tunnelCounters(readCommand("/usr/bin/xray api statsquery --server=127.0.0.1:19095 -timeout 1 -pattern 'outbound>>>proxy>>>traffic>>>' 2>/dev/null"));
	let selected = null;
	for (let server in data.servers)
		if (server.id == data.selected_server)
			selected = { id: server.id, name: server.name, protocol: server.protocol, address: server.address, latency: server.latency, availability: server.availability };
	let wanStatus = readJson('/tmp/vasle-wan.json', null);
	if (wanStatus == null) {
		let output = readCommand("ubus call network.interface.wan status 2>/dev/null");
		try { wanStatus = json(output); } catch (e) { wanStatus = {}; }
	}
	let device = wanStatus?.device || 'wan';
	if (!match(device, /^[A-Za-z0-9._-]{1,32}$/)) device = 'wan';
	let rx = readfile(`/sys/class/net/${device}/statistics/rx_bytes`) || '0';
	let tx = readfile(`/sys/class/net/${device}/statistics/tx_bytes`) || '0';
	let uptimeText = readfile('/proc/uptime') || '0';
	let bootUptime = +(split(uptimeText, ' ')[0] || 0);
	let startedAt = cfg.started_at;
	let health = cfg.monitor ? readJson('/var/run/vasle/health.json', {}) : {};
	let ipCache = readJson('/tmp/vasle-public-ip.json', {});
	let privateReady = privateTempDirectoryReady();
	let app = privateReady ? readJson(PRIVATE_TMP_DIR + '/app-update.json', {}) : {};
	let packageState = privateReady ? trim(readfile(PRIVATE_TMP_DIR + '/package-state') || '') : '';
	let publicIP = null;
	if (cfg.public_ip) {
		if (ipCache.expires > time())
			publicIP = ipCache.value;
		else {
			publicIP = trim(readCommand('/usr/bin/curl --silent --fail --max-time 3 https://checkip.amazonaws.com 2>/dev/null'));
			if (publicIP && match(publicIP, /^[0-9a-fA-F:.]{3,45}$/))
				saveJson('/tmp/vasle-public-ip.json', { value: publicIP, expires: time() + 120 });
		}
	}
	if (publicIP && !match(publicIP, /^[0-9a-fA-F:.]{3,45}$/)) publicIP = null;
	return {
		provider: cfg.provider,
		app_version: trim(readfile('/usr/share/vasle/VERSION') || ''),
		app_updates: cfg.app_updates,
		app_prereleases: cfg.app_prereleases,
		app_release: { status: app?.status, version: app?.version, checked: app?.checked },
		package_state: packageState in [ 'running', 'complete', 'failed' ] ? packageState : null,
		strict_dns: cfg.strict_dns,
		kill_switch: cfg.kill_switch,
		monitor: cfg.monitor,
		fallback: cfg.fallback,
		guard: trim(readCommand('/usr/libexec/vasle/network guard 2>/dev/null')),
		health: selected && health.id == selected.id && health.started == startedAt ? health : {},
		proxy_router: cfg.proxy_router,
		autoconnect: cfg.autoconnect,
		auto_update: cfg.auto_update,
		refresh_hours: cfg.refresh_hours,
		public_ip_enabled: cfg.public_ip,
		uptime_seconds: proxy.active ? (startedAt ? max(0, time() - startedAt) : int(bootUptime)) : 0,
		selected,
		xray: { running: serviceRunning('vasle-xray'), enabled: init_enabled('vasle-xray') },
		transparent_proxy: { running: proxy.active, state: proxy.state, enabled: init_enabled('vasle') },
		firefox: { available: armanAvailable(), running: serviceRunning('arman-vpn'), enabled: init_enabled('arman-vpn') },
		traffic: { download: +trim(rx), upload: +trim(tx), interface: device },
		tunnel_stats: cfg.tunnel_stats,
		tunnel_traffic: counters,
		public_ip: publicIP
	};
}
