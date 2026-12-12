function parseIpv4(address) {
	if (!match(address, /^[0-9.]+$/))
		return null;

	let parts = split(address, '.');
	if (length(parts) != 4)
		return null;

	let octets = [];
	for (let part in parts) {
		if (!match(part, /^[0-9]{1,3}$/) || (length(part) > 1 && substr(part, 0, 1) == '0') || +part > 255)
			return null;
		push(octets, +part);
	}

	return octets;
}
function validDnsHost(host) {
	if (type(host) != 'string' || !length(host) || length(host) > 253)
		return false;
	if (index(host, ':') >= 0)
		return match(host, /^[A-Fa-f0-9:]+$/);
	if (match(host, /^[0-9.]+$/)) {
		let parts = split(host, '.');
		if (length(parts) != 4)
			return false;
		for (let part in parts)
			if (!match(part, /^[0-9]{1,3}$/) || +part > 255)
				return false;
		return true;
	}
	if (!match(host, /^[A-Za-z0-9.-]+$/) || match(host, /(^[.-]|[.-]$|\.\.)/))
		return false;
	for (let part in split(host, '.'))
		if (!length(part) || length(part) > 63 || match(part, /^-|-$|[^A-Za-z0-9-]/))
			return false;
	return true;
}
function validSubscriptionHost(host) {
	if (!validDnsHost(host))
		return false;

	if (match(host, /^[0-9.]+$/))
		return parseIpv4(host) != null;

	/* Avoid search-domain names and legacy one-part numeric host forms. */
	if (index(host, '.') < 0)
		return false;

	let labels = split(host, '.');
	return match(labels[length(labels) - 1], /[A-Za-z]/);
}
function subscriptionUrlParts(value) {
	if (type(value) != 'string' || length(value) > 2048 ||
	    !match(value, /^https:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][^ ]*)?$/) ||
	    match(value, /[\x01-\x1f]/) || index(value, sprintf('%c', 0)) >= 0)
		return null;

	let authority = replace(substr(value, 8), /[/?#].*$/, '');
	let parts = split(authority, ':');
	if (length(parts) < 1 || length(parts) > 2 || !validSubscriptionHost(parts[0]))
		return null;
	if (length(parts) == 2 && length(parts[1]) > 1 && substr(parts[1], 0, 1) == '0')
		return null;

	let port = length(parts) == 2 ? +parts[1] : 443;
	if (port < 1 || port > 65535)
		return null;

	return { host: parts[0], port };
}
function validSubscriptionUrl(value) {
	return subscriptionUrlParts(value) != null;
}

function defaultXrayOptions() {
	return {
		dns: { mode: 'current', servers: [], queryStrategy: 'current' },
		routing: { domainStrategy: 'current', rules: [], ruleOverrides: [] }
	};
}

function cloneJson(value) {
	return json(sprintf('%J', value));
}

function parseIpv6Group(group) {
	if (!length(group) || length(group) > 4 || !match(group, /^[A-Fa-f0-9]+$/))
		return null;

	let digits = '0123456789abcdef', value = 0;
	for (let i = 0; i < length(group); i++) {
		let digit = index(digits, lc(substr(group, i, 1)));
		if (digit < 0)
			return null;
		value = value * 16 + digit;
	}

	return value;
}

function parseIpv6(address) {
	if (!match(address, /^[A-Fa-f0-9:]+$/))
		return null;

	let compressedAt = index(address, '::'), groups = [];
	if (compressedAt < 0) {
		let parts = split(address, ':');
		if (length(parts) != 8)
			return null;
		for (let part in parts) {
			let group = parseIpv6Group(part);
			if (group == null)
				return null;
			push(groups, group);
		}
		return groups;
	}

	let rightText = substr(address, compressedAt + 2);
	if (index(rightText, '::') >= 0)
		return null;
	let leftText = substr(address, 0, compressedAt);
	let left = length(leftText) ? split(leftText, ':') : [];
	let right = length(rightText) ? split(rightText, ':') : [];
	let zeroCount = 8 - length(left) - length(right);
	if (zeroCount < 1)
		return null;

	for (let part in left) {
		let group = parseIpv6Group(part);
		if (group == null)
			return null;
		push(groups, group);
	}
	for (let i = 0; i < zeroCount; i++)
		push(groups, 0);
	for (let part in right) {
		let group = parseIpv6Group(part);
		if (group == null)
			return null;
		push(groups, group);
	}

	return groups;
}

function isPublicAddress(address) {
	if (index(address, ':') >= 0) {
		let groups = parseIpv6(address);
		if (!groups || groups[0] < 0x2000 || groups[0] > 0x3fff)
			return false;

		/* Exclude special-use protocol assignments, documentation and 6to4. */
		if (groups[0] == 0x2001 && (groups[1] <= 0x01ff || groups[1] == 0x0db8))
			return false;
		if (groups[0] == 0x2002)
			return false;
		if (groups[0] == 0x3fff && groups[1] <= 0x0fff)
			return false;

		return true;
	}

	let octets = parseIpv4(address);
	if (!octets)
		return false;
	let a = octets[0], b = octets[1], c = octets[2];
	if (a == 0 || a == 10 || a == 127 || a >= 224)
		return false;
	if (a == 100 && b >= 64 && b <= 127)
		return false;
	if (a == 169 && b == 254)
		return false;
	if (a == 172 && b >= 16 && b <= 31)
		return false;
	if (a == 192 && b == 168)
		return false;
	if (a == 192 && b == 0 && (c == 0 || c == 2))
		return false;
	if (a == 192 && b == 88 && c == 99)
		return false;
	if (a == 198 && (b == 18 || b == 19 || (b == 51 && c == 100)))
		return false;
	if (a == 203 && b == 0 && c == 113)
		return false;

	return true;
}

function resolveSubscriptionAddress(host) {
	if (match(host, /^[0-9.]+$/))
		return isPublicAddress(host) ? host : null;

	/* This OpenWrt Ucode runtime only supports the shell-command popen form.
	 * The validated hostname is still passed as one quoted argument. */
	let lookupHost = shellquote(`${host}.`);
	let proc = popen(`/usr/bin/nslookup -timeout=3 -retry=1 ${lookupHost}`, 'r');
	if (!proc)
		return null;
	let output = proc.read('all') || '';
	let exitCode = proc.close();
	if (exitCode == null || exitCode != 0)
		return null;

	let foundName = false, ipv4 = null, ipv6 = null;
	for (let line in split(output, '\n')) {
		if (match(line, /^\s*Name:\s*/i)) {
			foundName = true;
			continue;
		}
		if (!foundName || !match(line, /^\s*Address(\s+[0-9]+)?:\s*/i))
			continue;

		let address = replace(trim(line), /^Address(\s+[0-9]+)?:\s*/i, '');
		address = replace(address, /\s+.*$/, '');
		if (!isPublicAddress(address))
			return null;
		if (index(address, ':') >= 0) {
			if (!ipv6)
				ipv6 = lc(address);
		}
		else if (!ipv4) {
			ipv4 = address;
		}
	}

	return ipv4 || ipv6;
}

function fetchSubscription(url, timeout) {
	let endpoint = subscriptionUrlParts(url);
	if (!endpoint)
		return '';

	let address = resolveSubscriptionAddress(endpoint.host);
	if (!address)
		return '';

	let resolveAddress = index(address, ':') >= 0 ? `[${address}]` : address;
	let resolve = `${endpoint.host}:${endpoint.port}:${resolveAddress}`;
	/* Pin this request to a validated DNS answer. Do not follow redirects: each
	 * redirect would require a fresh address check and a new pinned request. */
	let config = `url = ${curlConfigQuote(url)}\nproto = "=https"\nmax-time = ${timeout}\nmax-filesize = 4194304\nsilent\nshow-error\nfail\n`;
	config += `resolve = ${curlConfigQuote(resolve)}\n`;
	let path = writePrivateTemp(config, 'subscription-fetch');
	if (!path) return '';
	let result = readCommand(`/usr/bin/curl --config ${shellquote(path)} 2>/dev/null`);
	unlink(path);
	return result;
}
