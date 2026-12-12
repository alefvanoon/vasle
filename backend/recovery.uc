function saveProtection(options) {
	let c = cursor();
	for (let key in [ 'strict_dns', 'kill_switch', 'monitor' ])
		if (!c.set('vasle', 'main', key, options[key] ? '1' : '0'))
			return false;
	return c.set('vasle', 'main', 'fallback', options.fallback) && c.commit('vasle');
}

function setProtection(request) {
	let options = request.args;
	for (let key in [ 'strict_dns', 'kill_switch', 'monitor' ])
		if (type(options[key]) != 'bool')
			return { error: 'Invalid protection settings' };
	let previous = settings();
	if (previous.provider != 'direct' || previous.enabled || serviceRunning('vasle-xray') ||
	    transparentState().state != 'inactive')
		return { error: 'Disconnect Vasle before changing LAN protection or monitoring' };
	if (type(options.fallback) != 'string')
		return { error: 'Invalid fallback server' };
	if (!options.monitor)
		options.fallback = '';
	if (length(options.fallback)) {
		let found = false;
		for (let server in loadData().servers)
			if (server.id == options.fallback && validId(server.id) && validServer(server))
				found = true;
		if (!found)
			return { error: 'Choose a valid fallback server' };
	}
	if (!releaseProtection() || !saveProtection(options))
		return { error: 'Could not save LAN protection settings' };
	if (system('/usr/libexec/vasle/reconcile-cron') != 0) {
		if (!saveProtection(previous) || system('/usr/libexec/vasle/reconcile-cron') != 0)
			return { error: 'Could not recover the monitoring schedule. Check cron and Vasle settings.' };
		return { error: 'Could not update the monitoring schedule. Previous settings restored.' };
	}
	return { result: true };
}

function tunnelHealthy() {
	if (!serviceRunning('vasle-xray') || !transparentState().active)
		return false;
	for (let target in probeTargets()) {
		let code = readCommand(`/usr/bin/curl -q --noproxy '*' --silent --max-time 3 --connect-to ${target.host}:443:127.0.0.1:${target.port} --output /dev/null --write-out '%{http_code}' https://${target.host}/generate_204 2>/dev/null`);
		if (trim(code) == '204') return true;
	}
	return false;
}

function recoveryStatus(state, action) {
	state.verified = tunnelHealthy();
	return action + (state.verified ? '. Tunnel verified' : '. Tunnel probe failed');
}

function healthCheck() {
	let cfg = settings();
	if (!cfg.monitor || !cfg.enabled || cfg.provider != 'xray')
		return { result: true };
	let data = loadData(), id = data.selected_server;
	if (!validId(id) || !length(filter(data.servers, server => server.id == id && validServer(server))))
		return { error: 'No valid server for monitoring' };
	let path = '/var/run/vasle/health.json';
	let now = time(), state = readJson(path, {});
	if (state.id != id || state.started != cfg.started_at || state.checked > now)
		state = { id, started: cfg.started_at, failures: 0, retry: 0 };
	if (state.checked && now - state.checked < 45)
		return { result: true };
	state.checked = now;
	let healthy = tunnelHealthy();
	state.verified = healthy;
	state.failures = healthy ? 0 : state.failures + 1;
	state.status = healthy ? 'Healthy' : 'Probe failed';
	if (state.failures >= 3 && now >= state.retry) {
		state.retry = now + 300;
		state.failures = 0;
		state.status = 'Recovery pending';
		if (!saveJson(path, state))
			return { error: 'Could not record recovery cooldown' };
		let routing = transparentState();
		if (routing.partial)
			state.status = 'Routing inconsistent. Check diagnostics';
		else if (!routing.active) {
			let ready = serviceRunning('vasle-xray') ||
				(init_action('vasle-xray', 'start') == 0 && waitManagedXray());
			state.status = ready && init_action('vasle', 'start') == 0 && transparentState().active
				? recoveryStatus(state, 'Routing restarted') : 'Routing recovery failed';
		}
		else if (cfg.fallback && cfg.fallback != id && validId(cfg.fallback) &&
		         length(filter(data.servers, server => server.id == cfg.fallback && validServer(server)))) {
			let switched = selectServer({ args: { id: cfg.fallback } });
			if (switched.error)
				state.status = 'Fallback activation failed';
			else if (tunnelHealthy()) {
				state.id = cfg.fallback;
				state.verified = true;
				state.status = 'Fallback verified';
			}
			else {
				let restored = selectServer({ args: { id } });
				state.status = restored.error ? 'Fallback and rollback failed' : recoveryStatus(state, 'Original server reselected');
			}
		}
		else {
			state.status = init_action('vasle-xray', 'restart') == 0 && waitManagedXray() &&
				init_action('vasle', 'start') == 0 && transparentState().active
				? recoveryStatus(state, 'Xray restarted') : 'Restart failed';
		}
	}
	return saveJson(path, state) ? { result: true } : { error: 'Could not record tunnel health' };
}
