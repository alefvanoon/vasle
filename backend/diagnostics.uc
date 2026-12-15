function realDelay(server) {
	let mode = 'normal';
	if (settings().proxy_router) {
		let state = transparentState().state;
		if (state == 'active')
			mode = 'routed';
		else if (state != 'inactive')
			return { error: 'Cannot verify the active traffic rules for Real Delay' };
	}
	let outbound = outboundFor(server);
	if (outbound.error)
		return { latency: null };

	let host = probeTargets()[0].host, port = 19096;
	let config = {
		log: { loglevel: 'none' },
		inbounds: [ {
			listen: '127.0.0.1', port, protocol: 'dokodemo-door',
			settings: { address: host, port: 443, network: 'tcp' }
		} ],
		outbounds: [ outbound ]
	};
	// Xray 26.11.9 checks the file extension even with -format json.
	let path = writePrivateTemp(sprintf('%J', config), 'real-delay', '.json');
	if (!path)
		return { error: 'Could not prepare the Real Delay test' };
	let output = trim(readCommand(`/usr/libexec/vasle/real-delay ${shellquote(path)} ${shellquote(host)} ${port} ${mode} 2>/dev/null`));
	unlink(path);
	if (output == 'isolation')
		return { error: 'Could not isolate Real Delay from the active VPN. Check the vasle-xray group and BusyBox start-stop-daemon.' };
	if (!length(output))
		return { error: 'Could not start the Real Delay probe. Check Xray and local port 19096.' };
	let result = match(output, /^204 ([0-9]+[.][0-9]+)$/);
	return { latency: result ? int(+result[1] * 1000 + 0.5) : null };
}

function testLatency(request) {
	let id = request.args?.id;
	if (!validId(id))
		return { error: 'Invalid server ID' };
	let data = loadData(), server = null;
	for (let item in data.servers)
		if (item.id == id) server = item;
	if (!server || !validServer(server))
		return { error: 'Server not found or invalid' };
	let result = realDelay(server);
	if (result.error)
		return result;
	server.latency = result.latency;
	server.availability = result.latency == null ? 'unavailable' : 'available';
	if (!saveJson(DATA_FILE, data))
		return { error: 'Could not save Real Delay results' };
	return { id, latency: server.latency, availability: server.availability };
}

function diagnostics(request) {
	let dns = readCommand('/usr/bin/nslookup -timeout=3 -retry=1 example.com 127.0.0.1 2>&1');
	let ok = match(dns, /Name:\s*example[.]com/i) != null && match(dns, /Address:\s*[0-9a-f:.]+/i) != null;
	let ip = status().public_ip;
	return {
		dns: { ok, summary: ok ? 'DNS answered example.com' : 'DNS test failed' },
		xray: serviceRunning('vasle-xray'),
		transparent_proxy: transparentState().active,
		firefox: armanAvailable() ? serviceRunning('arman-vpn') : false,
		public_ip: ip,
		internet_test: 'Internet test has not been run'
	};
}

function internetTest() {
	let output = readCommand('/usr/bin/curl --silent --show-error --location --max-time 6 --output /dev/null --write-out "%{http_code} %{time_total}" https://connectivitycheck.gstatic.com/generate_204 2>&1');
	let parts = split(trim(output), ' ');
	let code = +(parts[0] || 0), elapsed = +(parts[1] || 0);
	return { ok: code == 204 || (code >= 200 && code < 400), http_status: code, seconds: elapsed, detail: code ? 'Received an HTTP response' : 'Internet connectivity check failed' };
}
