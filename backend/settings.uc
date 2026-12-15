function settings() {
	let c = cursor();
	return {
		provider: c.get('vasle', 'main', 'provider') || 'direct',
		enabled: c.get('vasle', 'main', 'enabled') == '1',
		autoconnect: c.get('vasle', 'main', 'autoconnect') == '1',
		strict_dns: c.get('vasle', 'main', 'strict_dns') == '1',
		kill_switch: c.get('vasle', 'main', 'kill_switch') == '1',
		monitor: c.get('vasle', 'main', 'monitor') == '1',
		tunnel_stats: c.get('vasle', 'main', 'tunnel_stats') == '1',
		fallback: c.get('vasle', 'main', 'fallback') || '',
		proxy_router: c.get('vasle', 'main', 'proxy_router') == '1',
		refresh_hours: +(c.get('vasle', 'main', 'refresh_hours') || 6),
		app_updates: c.get('vasle', 'main', 'app_updates') || 'manual',
		app_prereleases: c.get('vasle', 'main', 'app_prereleases') == '1',
		auto_update: c.get('vasle', 'main', 'auto_update') == '1',
		public_ip: c.get('vasle', 'main', 'public_ip') == '1',
		started_at: +(c.get('vasle', 'main', 'started_at') || 0)
	};
}

function setSetting(key, value) {
	let c = cursor();
	if (!c.get('vasle', 'main'))
		c.set('vasle', 'main', 'vasle');
	c.set('vasle', 'main', key, sprintf('%s', value));
	return c.commit('vasle');
}

function managedXrayRunning() {
	let marker = readfile('/var/run/vasle/xray.ready');
	if (marker == null)
		return false;
	let pid = null;
	for (let line in split(marker, '\n'))
		if (match(line, /^pid=[0-9]{1,10}$/))
			pid = substr(line, 4);
	if (pid == null)
		return false;
	if (!match(pid, /^[0-9]{1,10}$/) || +pid < 2)
		return false;
	if (system(`/bin/kill -0 ${pid} >/dev/null 2>&1`) != 0)
		return false;
	let commandLine = readfile(`/proc/${pid}/cmdline`) || '';
	return index(commandLine, X_CONFIG) >= 0;
}


function armanAvailable() {
	return system(`/usr/bin/test -x ${shellquote(ARMAN_BIN)}`) == 0;
}


function serviceRunning(name) {
	if (name == 'vasle-xray')
		return managedXrayRunning();
	if (name == 'xray')
		return system('/bin/pidof xray >/dev/null 2>&1') == 0;
	if (name == 'arman-vpn')
		return system("/bin/pidof arman-vpn-core >/dev/null 2>&1") == 0;
	return false;
}

function transparentState() {
	let state = trim(readCommand('/usr/libexec/vasle/network status 2>/dev/null'));
	if (!(state in [ 'active', 'inactive', 'transitioning', 'unhealthy' ]))
		state = 'unhealthy';
	return {
		state,
		active: state == 'active',
		partial: state == 'transitioning' || state == 'unhealthy'
	};
}

function xrayConfig() {
	let config = readJson(X_CONFIG, null);
	if (!config || type(config.outbounds) != 'array')
		return null;
	let matches = [];
	for (let i = 0; i < length(config.outbounds); i++)
		if (config.outbounds[i]?.tag == 'proxy')
			push(matches, i);
	if (length(matches) != 1)
		return null;
	return { config, index: matches[0] };
}
