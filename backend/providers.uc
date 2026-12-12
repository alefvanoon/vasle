function saveProviderState(provider, started, autoconnect) {
	let c = cursor();
	if (!c.get('vasle', 'main') ||
	    !c.set('vasle', 'main', 'provider', provider) ||
	    !c.set('vasle', 'main', 'started_at', sprintf('%d', started)) ||
	    !c.set('vasle', 'main', 'autoconnect', autoconnect ? '1' : '0') ||
	    !c.commit('vasle'))
		return false;
	let saved = settings();
	return saved.provider == provider && saved.started_at == started && saved.autoconnect == autoconnect;
}

function stopFirefoxCore() {
	if (!armanAvailable() || !serviceRunning('arman-vpn'))
		return true;
	armanRequest('POST', '/api/power', { on: false });
	if (serviceRunning('arman-vpn'))
		init_action('arman-vpn', 'stop');
	return !serviceRunning('arman-vpn');
}

function disconnectProvider() {
	let wasFirefox = settings().provider == 'firefox';
	let stopped = stopTransparentProxy();
	if (stopped.error)
		return stopped;
	if (!releaseProtection())
		return { error: 'Interception stopped but LAN protection could not be released. Retry disconnect.' };
	// Never reconnect a provider to undo an explicit disconnect.
	let saved = saveProviderState('direct', 0, false);
	let boot = syncBootProvider('direct');
	let coreStopped = !wasFirefox || stopFirefoxCore();
	if (!saved || boot.error || !coreStopped)
		return { error: 'Interception is off.' + (saved ? '' : ' Direct mode could not be saved.') +
			(boot.error ? ' ' + boot.error : '') + (coreStopped ? '' : ' Firefox VPN could not be stopped.') };
	return { result: true };
}

function recoverProvider(before, reason) {
	let stopped = stopTransparentProxy();
	if (stopped.error)
		return { error: reason + '; recovery interrupted: ' + stopped.error };
	let cfg = before.settings;
	let recovered = before.config != null
		? atomicWrite(X_CONFIG, before.config) && readfile(X_CONFIG) == before.config
		: !lstat(X_CONFIG) || unlink(X_CONFIG);

	let saved = saveProviderState(cfg.provider, cfg.started_at, cfg.autoconnect);
	let boot = syncBootProvider(cfg.provider);
	let coreReady = true;
	if (before.firefox && cfg.provider == 'firefox' && before.active) {
		if (!serviceRunning('arman-vpn'))
			init_action('arman-vpn', 'start');
		coreReady = !armanRequest('POST', '/api/power', { on: true }).error;
	}
	else if (!before.firefox)
		coreReady = stopFirefoxCore();
	if (!recovered)
		return { error: reason + '; routing is off and the previous configuration could not be recovered; check startup services before reconnecting' };
	if (!saved || boot.error || !coreReady)
		return { error: reason + '; provider recovery incomplete, check settings, startup services and Firefox VPN' };
	if (before.active) {
		let restored = runXrayProxy();
		if (restored.error)
			return { error: reason + '; previous VPN recovery failed: ' + restored.error };
	}
	return { error: reason + '; previous provider state restored' };
}

function setProvider(request) {
	let provider = request.args?.provider;
	if (!(provider in [ 'xray', 'direct', 'firefox' ]))
		return { error: 'Unknown VPN provider' };
	if (provider == 'direct')
		return disconnectProvider();
	let network = transparentState();
	let cfg = settings();
	let before = {
		settings: cfg, active: network.active, config: readfile(X_CONFIG),
		firefox: serviceRunning('arman-vpn')
	};
	if (network.partial || (network.active && !cfg.enabled) ||
	    network.active != serviceRunning('vasle-xray') ||
	    (network.active && (cfg.provider == 'direct' || !before.config ||
	     (cfg.provider == 'firefox' && !before.firefox))) ||
	    (before.config == null && lstat(X_CONFIG)))
		return { error: 'Restore consistent service and routing state before switching VPN providers' };

	let outbound = null;
	let data = loadData();
	if (provider == 'firefox') {
		if (!armanAvailable())
			return { error: 'Firefox VPN is unavailable: install the optional Arman VPN core first' };
		let core = readJson(ARMAN_CONFIG, null);
		let parts = split(core?.proxy?.listen || '127.0.0.1:10810', ':');
		let port = +(parts[length(parts) - 1]);
		if (length(parts) != 2 || parts[0] != '127.0.0.1' || !match(parts[1], /^[0-9]{1,5}$/) || port < 1 || port > 65535)
			return { error: 'Arman SOCKS proxy must listen on 127.0.0.1 with a valid port' };
		outbound = { tag: 'proxy', protocol: 'socks', settings: { servers: [ { address: '127.0.0.1', port } ] } };
		if (core?.proxy?.username && core?.proxy?.password)
			outbound.settings.servers[0].users = [ { user: core.proxy.username, pass: core.proxy.password } ];
		let reply = armanRequest('POST', '/api/power', { on: true });
		if (reply.error)
			return reply;
	}
	else {
		let server = null;
		for (let item in data.servers) if (item.id == data.selected_server) server = item;
		if (!server || !validServer(server))
			return { error: 'Select a valid Xray server before starting Vasle' };
		outbound = outboundFor(server);
		if (outbound.error)
			return outbound;
	}
	let applied = applyOutbound(outbound, data);
	if (applied.error) {
		let state = transparentState();
		if (state.partial || state.active != before.active || readfile(X_CONFIG) != before.config ||
		    serviceRunning('vasle-xray') != before.active)
			return recoverProvider(before, applied.error);
		if (provider == 'firefox' && !before.firefox && !stopFirefoxCore())
			return { error: applied.error + '; Firefox VPN cleanup failed' };
		return applied;
	}
	let started = runXrayProxy();
	if (started.error)
		return recoverProvider(before, started.error);
	if (!saveProviderState(provider, time(), cfg.autoconnect))
		return recoverProvider(before, 'Could not save provider settings');
	let boot = syncBootProvider(provider);
	if (boot.error)
		return recoverProvider(before, boot.error);
	if (provider == 'xray' && cfg.provider == 'firefox' && before.firefox && !stopFirefoxCore())
		return recoverProvider(before, 'Firefox VPN could not be stopped');
	return { result: true };
}

function serviceAction(request) {
	let action = request.args?.action;
	if (action == 'start')
		return setProvider({ args: { provider: 'xray' } });
	if (action == 'stop')
		return setProvider({ args: { provider: 'direct' } });
	if (action == 'restart') {
		if (settings().provider == 'direct' || !settings().enabled)
			return { error: 'Start an Xray provider before restarting it' };
		let network = transparentState();
		if (network.partial)
			return { error: `Vasle network state is ${network.state}; restart was refused to preserve traffic routing` };
		let wasActive = network.active;
		if (wasActive) {
			let removed = removeNetworkInterception();
			if (removed.error)
				return { error: `Could not safely suspend Vasle routing before restart: ${removed.error}` };
		}
		if (init_action('vasle-xray', 'restart') != 0 || !waitManagedXray()) {
			let removed = removeNetworkInterception();
			if (removed.error)
				return { error: `Managed Xray failed to restart; network cleanup could not be verified and Xray was left running for safety (${removed.error})` };
			if (!setSetting('enabled', '0'))
				return { error: 'Managed Xray failed to restart; routing is off, but the disabled state could not be saved' };
			if (init_action('vasle-xray', 'stop') != 0)
				return { error: 'Managed Xray failed to restart; routing is off, but the service could not be stopped' };
			return { error: 'Managed Xray failed to restart; traffic interception is verified off' };
		}
		if (wasActive && (init_action('vasle', 'start') != 0 || !transparentState().active)) {
			let removed = removeNetworkInterception();
			if (removed.error)
				return { error: `Xray restarted, but routing could not be restored and cleanup is unverified; Xray remains running for safety (${removed.error})` };
			if (!setSetting('enabled', '0'))
				return { error: 'Xray restarted, routing is verified off, but the disabled state could not be saved' };
			return { error: 'Xray restarted, but Vasle routing could not be restored; traffic interception is verified off' };
		}
		return { result: true };
	}
	return { error: 'Invalid service action' };
}

function setAutostart(request) {
	let enabled = request.args?.enabled;
	if (type(enabled) != 'bool')
		return { error: 'Invalid autostart value' };
	let provider = settings().provider;
	if (provider == 'direct') {
		if (enabled)
			return { error: 'Select a VPN provider before enabling connect-on-boot' };
		return setSetting('autoconnect', '0') ? { result: true } : { error: 'Could not save autostart setting' };
	}
	if (enabled && provider == 'xray' && !loadData().selected_server)
		return { error: 'Select an Xray server before enabling connect-on-boot' };
	if (provider == 'firefox' && !armanAvailable())
		return { error: 'Arman VPN core is not installed' };
	return syncBootProvider(provider, enabled);
}
