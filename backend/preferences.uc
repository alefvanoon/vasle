function setPackageUpdates(request) {
	let mode = request.args?.mode, previews = request.args?.prereleases;
	if (!(mode in [ 'manual', 'check', 'install' ]) || type(previews) != 'bool')
		return { error: 'Invalid Vasle update settings' };
	let previous = settings();
	function save(value, include) {
		let c = cursor();
		return c.set('vasle', 'main', 'app_updates', value) &&
			c.set('vasle', 'main', 'app_prereleases', include ? '1' : '0') && c.commit('vasle');
	}
	if (!save(mode, previews))
		return { error: 'Could not save Vasle update settings' };
	if (system('/usr/libexec/vasle/reconcile-cron') != 0) {
		if (!save(previous.app_updates, previous.app_prereleases) || system('/usr/libexec/vasle/reconcile-cron') != 0)
			return { error: 'Check Vasle update settings and cron. Schedule recovery failed.' };
		return { error: 'Could not activate the Vasle update schedule. Previous settings restored.' };
	}
	if (previous.app_prereleases != previews && privateTempDirectoryReady())
		unlink(PRIVATE_TMP_DIR + '/app-update.json');
	return { result: true };
}

function setTunnelStats(request) {
	let enabled = request.args.enabled;
	if (type(enabled) != 'bool')
		return { error: 'Invalid tunnel counter setting' };
	let cfg = settings();
	if (cfg.provider != 'direct' || cfg.enabled || managedXrayRunning() || transparentState().state != 'inactive')
		return { error: 'Disconnect Vasle before changing tunnel counters' };
	let config = xrayConfig()?.config;
	if (enabled && config?.api && config.api.tag != 'vasle-stats')
		return { error: 'Existing Xray API settings prevent enabling tunnel counters' };
	return setSetting('tunnel_stats', enabled ? '1' : '0') ? { result: true } : { error: 'Could not save tunnel counter setting' };
}

function setRouterProxy(request) {
	let enabled = request.args?.enabled;
	if (type(enabled) != 'bool')
		return { error: 'Invalid router traffic setting' };
	let previous = settings().proxy_router;
	let network = transparentState();
	if (network.partial)
		return { error: 'Restore stable Vasle routing before changing router traffic' };
	if (!setSetting('proxy_router', enabled ? '1' : '0'))
		return { error: 'Could not save router traffic setting' };
	if (!network.active)
		return { result: true };
	if (init_action('vasle', 'reload') == 0 && transparentState().active)
		return { result: true };
	if (!setSetting('proxy_router', previous ? '1' : '0') ||
	    init_action('vasle', 'reload') != 0 || !transparentState().active)
		return { error: 'Router traffic change failed and routing recovery could not be verified' };
	return { error: 'Router traffic change failed; previous routing restored' };
}

function setPublicIp(request) {
	let enabled = request.args?.enabled;
	if (type(enabled) != 'bool') return { error: 'Invalid public IP setting' };
	return setSetting('public_ip', enabled ? '1' : '0') ? { result: true } : { error: 'Could not save public IP setting' };
}

function setAutoUpdate(request) {
	let enabled = request.args?.enabled, hours = +request.args?.hours;
	if (type(enabled) != 'bool' || !(hours in [ 1, 3, 6, 12, 24 ]))
		return { error: 'Choose a supported subscription update interval' };
	let c = cursor();
	if (!c.get('vasle', 'main')) c.set('vasle', 'main', 'vasle');
	c.set('vasle', 'main', 'refresh_hours', sprintf('%d', hours));
	c.set('vasle', 'main', 'auto_update', enabled ? '1' : '0');
	if (!c.commit('vasle'))
		return { error: 'Could not save subscription update schedule' };
	if (system('/usr/libexec/vasle/reconcile-cron') != 0)
		return { error: 'Schedule saved, but cron could not be updated' };
	return { result: true };
}

function logs() {
	let text = readCommand("/sbin/logread | /bin/grep -iE 'xray|transparent_proxy|arman-vpn' | /usr/bin/tail -n 120");
	let date = trim(readCommand('/bin/date +%F'));
	if (match(date, /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/))
		text += '\n' + (readCommand(`/usr/bin/tail -n 80 ${shellquote(`${ARMAN_DIR}/user-data/logs/arman-vpn-${date}.log`)} 2>/dev/null`));
	return { lines: split(redact(text), '\n') };
}
