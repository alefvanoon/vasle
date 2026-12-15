function waitManagedXray() {
	for (let attempt = 0; attempt < 8; attempt++) {
		if (serviceRunning('vasle-xray'))
			return true;
		system('/bin/sleep 1');
	}
	return false;
}

// The procd runner starts routing after publishing xray.ready. Starting the
// network helper again here races the runner for its exclusive lock.
function waitForRouting() {
	for (let attempt = 0; attempt < 12; attempt++) {
		if (transparentState().active)
			return true;
		system('/bin/sleep 1');
	}
	return false;
}

function removeNetworkInterception() {
	let result = system('/usr/libexec/vasle/network stop >/dev/null 2>&1');
	let state = transparentState();
	if (result != 0 || state.state != 'inactive')
		return { error: `Vasle network cleanup could not be verified (status: ${state.state}); managed Xray remains unchanged` };
	return { result: true };
}

function stopTransparentProxy() {
	if (!setSetting('enabled', '0'))
		return { error: 'Could not disable Vasle network activation; managed Xray remains unchanged' };
	let removed = removeNetworkInterception();
	if (removed.error)
		return removed;
	if (init_action('vasle-xray', 'stop') != 0)
		return { error: 'Network rules are off, but managed Xray could not be stopped' };
	return { result: true };
}

function runXrayProxy() {
	if (xrayConfig() == null)
		return { error: 'Select a server and create a valid Vasle Xray configuration first' };
	if (!setSetting('enabled', '1'))
		return { error: 'Could not enable the managed Xray service' };
	if (init_action('vasle-xray', 'start') != 0 || !waitManagedXray()) {
		let disabled = setSetting('enabled', '0');
		let removed = removeNetworkInterception();
		if (removed.error)
			return { error: `Managed Xray failed validation or did not become ready; network cleanup could not be verified and Xray was left unchanged (${removed.error})` };
		if (!disabled)
			return { error: 'Managed Xray failed validation; interception is verified off, but the disabled state could not be saved' };
		if (init_action('vasle-xray', 'stop') != 0)
			return { error: 'Managed Xray failed validation; interception is verified off, but Xray could not be stopped' };
		return { error: 'Managed Xray failed validation or did not become ready' };
	}
	if (!waitForRouting()) {
		let disabled = setSetting('enabled', '0');
		let removed = removeNetworkInterception();
		if (removed.error)
			return { error: `Vasle activation failed and network cleanup could not be verified; managed Xray was left running for safety (${removed.error})` };
		if (!disabled)
			return { error: 'Vasle activation failed and interception is off, but the disabled state could not be saved; managed Xray remains running' };
		if (init_action('vasle-xray', 'stop') != 0)
			return { error: 'Vasle activation failed and interception is off, but managed Xray could not be stopped' };
		return { error: 'Vasle firewall and routing could not be activated; interception was verified off' };
	}
	return { result: true };
}

function syncBootProvider(provider, requested) {
	let enabled = provider != 'direct' && (requested == null ? settings().autoconnect : requested);
	let services = [ 'vasle', 'vasle-xray' ];
	if (armanAvailable())
		push(services, 'arman-vpn');
	let changes = [], failure = null;
	for (let name in services) {
		let desired = enabled && (name != 'arman-vpn' || provider == 'firefox');
		let previous = !!init_enabled(name);
		if (previous == desired)
			continue;
		push(changes, { name, previous });
		if (init_action(name, desired ? 'enable' : 'disable') != 0 || !!init_enabled(name) != desired) {
			failure = 'Could not change startup for ' + name;
			break;
		}
	}
	if (!failure && requested != null && !setSetting('autoconnect', enabled ? '1' : '0'))
		failure = 'Could not save autostart setting';
	if (!failure)
		return { result: true };
	let restored = true;
	for (let change in changes) {
		if (init_action(change.name, change.previous ? 'enable' : 'disable') != 0 ||
		    !!init_enabled(change.name) != change.previous)
			restored = false;
	}
	return { error: restored ? failure : failure + '; startup recovery incomplete, check service settings' };
}

function releaseProtection() {
	unlink('/var/run/vasle/health.json');
	return system('/usr/libexec/vasle/network release >/dev/null 2>&1') == 0;
}

function checkSelectionLoss() {
	let network = transparentState();
	if (network.partial)
		return { error: `Vasle network state is ${network.state}; the selected server was left unchanged` };
	if (network.state == 'inactive' && settings().provider == 'direct' && !serviceRunning('vasle-xray'))
		return { result: true };
	return { error: 'The active server would be removed. Select another server or disconnect before updating this subscription.' };
}
