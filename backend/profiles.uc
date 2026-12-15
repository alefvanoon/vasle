function validId(value) {
	return type(value) == 'string' && match(value, /^[A-Za-z0-9_-]{1,100}$/);
}

function validName(value, limit) {
	return type(value) == 'string' && length(trim(value)) > 0 && length(value) <= (limit || 120) && !match(value, /[\x01-\x1f]/) && index(value, sprintf('%c', 0)) < 0;
}

function validServer(server) {
	if (type(server) != 'object' || !validId(server.id) || !validName(server.name, 120))
		return false;
	if (!(server.protocol in [ 'vless', 'vmess' ]))
		return false;
	if (type(server.address) != 'string' || length(server.address) > 253 || !match(server.address, /^[A-Za-z0-9._:-]+$/))
		return false;
	if (!match(sprintf('%s', server.port), /^[0-9]{1,5}$/) || (+server.port) < 1 || (+server.port) > 65535)
		return false;
	if (!(server.network in [ 'tcp', 'ws', 'grpc', 'http', 'httpupgrade', 'h2', 'kcp', 'quic', 'xhttp' ]))
		return false;
	if (!(server.security in [ 'none', 'tls', 'reality' ]))
		return false;
	if (type(server.userId) != 'string' || length(server.userId) > 128 || !length(server.userId))
		return false;
	if (server.protocol == 'vmess' && server.security == 'reality')
		return false;
	if (server.security == 'reality' && !validName(server.publicKey || '', 512))
		return false;
	return true;
}

function resolveServerAddress(address) {
	if (index(address, ':') >= 0 || match(address, /^[0-9.]+$/))
		return address;

	// Bootstrap before Xray starts. Prefer WAN DNS, then the router's configured
	// resolver (including dnsmasq with static upstreams or local overrides).
	let resolvers = [], seen = {};
	let host = substr(address, -1) == '.' ? address : address + '.';
	if (substr(host, 0, 1) == '-')
		return null;
	for (let path in [ '/tmp/resolv.conf.d/resolv.conf.auto', '/etc/resolv.conf' ]) {
		for (let line in split(readfile(path) || '', '\n')) {
			let ns = match(trim(line), /^nameserver\s+([0-9A-Fa-f:.]+(%[A-Za-z0-9_.-]+)?)(\s|$)/);
			if (!ns || exists(seen, ns[1]))
				continue;
			seen[ns[1]] = true;
			push(resolvers, ns[1]);
		}
	}
	// Both files may point to the same empty netifd file during WAN renewal.
	if (!length(resolvers))
		push(resolvers, '127.0.0.1');

	for (let resolver in resolvers) {
		let output = readCommand(`/usr/bin/nslookup -type=A -type=AAAA -timeout=2 -retry=1 ${shellquote(host)} ${shellquote(resolver)} 2>/dev/null`);
		let inAnswer = false, ipv6 = null;
		for (let row in split(output, '\n')) {
			if (match(trim(row), /^Name:/i)) {
				inAnswer = true;
				continue;
			}
			let answer = inAnswer ? match(trim(row), /^Address(\s+[0-9]+)?:\s*([0-9a-f:.]+)(\s|$)/i) : null;
			if (!answer) continue;
			if (parseIpv4(answer[2])) return answer[2];
			if (!ipv6 && parseIpv6(answer[2])) ipv6 = answer[2];
		}
		if (ipv6) return ipv6;
	}

	return null;
}

function cleanServer(input) {
	let server = {};
	for (let key in [ 'id', 'subscription_id', 'name', 'protocol', 'address', 'port', 'network', 'security', 'userId', 'alterId', 'cipher', 'flow', 'serverName', 'fingerprint', 'publicKey', 'shortId', 'spiderX', 'host', 'path', 'serviceName', 'alpn', 'headerType', 'mode', 'favorite', 'latency', 'availability', 'updated_at' ])
		if (exists(input, key))
			server[key] = input[key];
	if (!validServer(server))
		return null;
	server.port = +server.port;
	server.favorite = !!server.favorite;
	return server;
}

function decodeComponent(value) {
	let result = '';
	for (let i = 0; i < length(value);) {
		let ch = substr(value, i, 1);
		if (ch == '+') {
			result += ' ';
			i++;
		}
		else if (ch == '%') {
			if (i + 2 >= length(value)) return null;
			let hex = substr(value, i + 1, 2);
			if (!match(hex, /^[0-9A-Fa-f]{2}$/)) return null;
			result += sprintf('%c', int(hex, 16));
			i += 3;
		}
		else {
			result += ch;
			i++;
		}
	}
	return result;
}

function subscriptionQuery(value) {
	let result = {};
	for (let component in split(value, '&')) {
		let pair = match(component, /^([^=]+)=(.*)$/);
		if (!pair) continue;
		let key = decodeComponent(pair[1]), val = decodeComponent(pair[2]);
		if (key != null && val != null) result[key] = val;
	}
	return result;
}

function identity(server) {
	return join('|', [
		server.protocol, lc(server.address), server.port, server.userId, server.alterId || 0,
		server.network, server.security, server.host || '', server.path || '', server.serviceName || '',
		server.serverName || '', server.publicKey || '', server.shortId || '', server.flow || ''
	]);
}

function automaticId(server) {
	let key = identity(server), hash = 0;
	for (let i = 0; i < length(key); i++)
		hash = (hash * 33 + ord(substr(key, i, 1))) % 2147483647;
	return `auto-${hash}`;
}

function parseVlessLink(link) {
	let value = substr(link, 8), fragment = '', query = '';
	let hashAt = index(value, '#');
	if (hashAt >= 0) {
		fragment = decodeComponent(substr(value, hashAt + 1));
		value = substr(value, 0, hashAt);
	}
	let queryAt = index(value, '?');
	if (queryAt >= 0) {
		query = substr(value, queryAt + 1);
		value = substr(value, 0, queryAt);
	}
	let authority = match(value, /^([^@]+)@(\[[0-9A-Fa-f:]+\]|[^:]+):([0-9]+)$/);
	if (!authority) return null;
	let params = subscriptionQuery(query), address = replace(authority[2], /^\[|\]$/g, '');
	let server = {
		protocol: 'vless', userId: decodeComponent(authority[1]), address,
		port: +authority[3], name: fragment || `VLESS ${address}`,
		network: params.type || 'tcp', security: params.security || 'none', flow: params.flow || '',
		serverName: params.sni || params.serverName || '', fingerprint: params.fp || '',
		publicKey: params.pbk || params.publicKey || '', shortId: params.sid || params.shortId || '',
		spiderX: params.spx || '', host: params.host || params.authority || '', path: params.path || '',
		serviceName: params.serviceName || params.service_name || '', alpn: params.alpn || '',
		headerType: params.headerType || 'none', mode: params.mode || ''
	};
	server.id = automaticId(server);
	return cleanServer(server);
}

function parseVmessLink(link) {
	let encoded = replace(substr(link, 8), /-/g, '+');
	encoded = replace(encoded, /_/g, '/');
	while (length(encoded) % 4) encoded += '=';
	let decoded = b64dec(encoded);
	if (decoded == null) return null;
	let data;
	try { data = json(decoded); } catch (e) { return null; }
	let address = data.add || '', tls = lc(data.tls || '');
	let server = {
		protocol: 'vmess', userId: data.id || '', address, port: +data.port,
		name: data.ps || `VMess ${address}`, network: lc(data.net || 'tcp'),
		security: tls == 'tls' ? 'tls' : 'none', alterId: +(data.aid || 0), cipher: data.scy || 'auto',
		serverName: data.sni || '', host: data.host || '', path: data.path || '',
		fingerprint: data.fp || '', alpn: data.alpn || '', headerType: data.type || 'none'
	};
	server.id = automaticId(server);
	return cleanServer(server);
}

function parseSubscriptionFeed(input) {
	if (type(input) != 'string' || length(input) > 4194304)
		return { error: 'Feed is empty or too large' };
	let content = trim(input);
	if (!match(content, /^(vless|vmess):\/\//i)) {
		content = replace(replace(replace(content, /-/g, '+'), /_/g, '/'), /\s/g, '');
		while (length(content) % 4) content += '=';
		content = b64dec(content);
		if (content == null) return { error: 'Subscription Base64 data is invalid' };
	}
	let servers = [], seen = {}, duplicates = 0, invalid = 0;
	for (let line in split(content, /[\r\n]+/)) {
		line = trim(line);
		if (!length(line)) continue;
		let server = match(line, /^vless:\/\//i) ? parseVlessLink(line) : (match(line, /^vmess:\/\//i) ? parseVmessLink(line) : null);
		if (server == null) { invalid++; continue; }
		let key = identity(server);
		if (exists(seen, key)) { duplicates++; continue; }
		seen[key] = true;
		push(servers, server);
	}
	return length(servers) ? { servers, duplicates, invalid } : { error: 'No valid VLESS or VMess links found' };
}
