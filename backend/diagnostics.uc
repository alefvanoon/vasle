function testLatency(request) {
	let id = request.args?.id;
	if (!validId(id))
		return { error: 'Invalid server ID' };
	let data = loadData(), server = null;
	for (let item in data.servers)
		if (item.id == id) server = item;
	if (!server || !validServer(server))
		return { error: 'Server not found or invalid' };
	let output = readCommand(`/bin/ping -c 1 -W 2 ${shellquote(server.address)} 2>&1`);
	let matchResult = match(output, /time[=<]([0-9.]+)\s*ms/i);
	let latency = matchResult ? +matchResult[1] : null;
	for (let item in data.servers)
		if (item.id == id) { item.latency = latency; item.availability = latency == null ? 'unavailable' : 'available'; }
	saveJson(DATA_FILE, data);
	return { id, latency, availability: latency == null ? 'unavailable' : 'available' };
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
