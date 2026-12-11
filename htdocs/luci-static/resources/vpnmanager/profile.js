'use strict';
'require baseclass';

const transports = new Set([ 'tcp', 'ws', 'grpc', 'http', 'httpupgrade', 'h2', 'kcp', 'quic', 'xhttp' ]);
const securityTypes = new Set([ 'none', 'tls', 'reality' ]);

function fail(message) {
	throw new Error(message);
}

function decodeBase64(value) {
	let encoded = value.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');

	if (!encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 === 1)
		fail('Invalid VMess Base64 data');

	encoded = encoded.replace(/=+$/, '');
	encoded += '='.repeat((4 - encoded.length % 4) % 4);

	try {
		const binary = atob(encoded);
		const bytes = new Uint8Array(binary.length);

		for (let i = 0; i < binary.length; i++)
			bytes[i] = binary.charCodeAt(i);

		return new TextDecoder().decode(bytes);
	}
	catch (e) {
		fail('Invalid VMess Base64 data');
	}
}

function validPort(value) {
	const port = Number(value);

	if (!Number.isInteger(port) || port < 1 || port > 65535)
		fail('Server port must be between 1 and 65535');

	return port;
}

function validHost(value) {
	const host = String(value || '').trim().replace(/^\[|\]$/g, '');

	if (!host || /[\s\u0000-\u001f/\\@]/.test(host))
		fail('Invalid server address');

	return host;
}

function percentDecode(value) {
	try {
		return decodeURIComponent(value.replace(/\+/g, '%20'));
	}
	catch (e) {
		fail('Invalid percent escape in server link');
	}
}

function stableId(server) {
	const fields = [
		server.protocol, server.address.toLowerCase(), server.port, server.userId,
		server.alterId, server.network, server.security, server.host, server.path,
		server.serviceName, server.serverName, server.publicKey, server.shortId, server.flow
	];
	const key = fields.map(value => String(value || '')).join('|');
	let a = 0x811c9dc5, b = 0x9e3779b9;

	for (let i = 0; i < key.length; i++) {
		a = Math.imul(a ^ key.charCodeAt(i), 0x01000193);
		b = Math.imul(b ^ key.charCodeAt(i), 0x85ebca6b);
	}

	return `${server.protocol}-${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`;
}

function finishServer(server) {
	server.address = validHost(server.address);
	server.port = validPort(server.port);
	server.network = String(server.network || 'tcp').toLowerCase();
	server.security = String(server.security || 'none').toLowerCase();

	if (!transports.has(server.network))
		fail('Unsupported transport type');
	if (!securityTypes.has(server.security))
		fail('Unsupported security type');
	if (server.protocol === 'vmess' && server.security === 'reality')
		fail('VMess does not support REALITY in Xray');
	if (!server.userId || /[\s\u0000-\u001f]/.test(server.userId))
		fail('Missing or invalid server user ID');
	if (server.security === 'reality' && !server.publicKey)
		fail('REALITY server link is missing its public key');
	if (server.flow && !/^[A-Za-z0-9._-]{1,80}$/.test(server.flow))
		fail('Invalid VLESS flow');

	server.name = String(server.name || `${server.protocol.toUpperCase()} ${server.address}`).trim().slice(0, 120);
	server.id = stableId(server);

	return server;
}

function parseVless(link) {
	let url;

	try {
		url = new URL(link);
	}
	catch (e) {
		fail('Invalid VLESS link');
	}

	if (url.protocol !== 'vless:' || !url.hostname || !url.port)
		fail('VLESS link must include a server address and port');

	const query = url.searchParams;
	const network = query.get('type') || 'tcp';
	const security = query.get('security') || 'none';

	return finishServer({
		protocol: 'vless',
		userId: percentDecode(url.username),
		address: url.hostname,
		port: url.port,
		name: percentDecode(url.hash.slice(1)) || '',
		network,
		security,
		flow: query.get('flow') || '',
		serverName: query.get('sni') || query.get('serverName') || '',
		fingerprint: query.get('fp') || '',
		publicKey: query.get('pbk') || query.get('publicKey') || '',
		shortId: query.get('sid') || query.get('shortId') || '',
		spiderX: query.get('spx') || '',
		host: query.get('host') || query.get('authority') || '',
		path: query.get('path') || '',
		serviceName: query.get('serviceName') || query.get('service_name') || '',
		alpn: query.get('alpn') || '',
		headerType: query.get('headerType') || 'none',
		mode: query.get('mode') || ''
	});
}

function parseVmess(link) {
	let data;

	try {
		data = JSON.parse(decodeBase64(link.slice('vmess://'.length)));
	}
	catch (e) {
		fail('Invalid VMess link data');
	}

	const tls = String(data.tls || '').toLowerCase();
	const network = String(data.net || 'tcp').toLowerCase();

	return finishServer({
		protocol: 'vmess',
		userId: String(data.id || ''),
		alterId: Number(data.aid || 0),
		cipher: String(data.scy || 'auto'),
		address: data.add,
		port: data.port,
		name: data.ps || '',
		network,
		security: tls === 'tls' ? 'tls' : 'none',
		serverName: data.sni || '',
		host: data.host || '',
		path: data.path || '',
		fingerprint: data.fp || '',
		alpn: data.alpn || '',
		headerType: data.type || 'none'
	});
}

function parseLink(link) {
	if (typeof link !== 'string' || link.length > 8192)
		fail('Server link is empty or too long');

	const value = link.trim();

	if (/^vless:\/\//i.test(value))
		return parseVless(value);
	if (/^vmess:\/\//i.test(value))
		return parseVmess(value);

	fail('Unsupported protocol; use a VLESS or VMess link');
}

function parseSubscription(input) {
	if (typeof input !== 'string' || input.length > 4 * 1024 * 1024)
		fail('Subscription is empty or exceeds 4 MiB');

	let content = input.trim();
	if (!/^(vless|vmess):\/\//i.test(content))
		content = decodeBase64(content);

	const servers = [], seen = new Set(), errors = [];
	let duplicates = 0;

	for (const line of content.split(/[\r\n]+/)) {
		if (!line.trim())
			continue;

		try {
			const server = parseLink(line.trim());
			if (seen.has(server.id)) {
				duplicates++;
				continue;
			}
			seen.add(server.id);
			servers.push(server);
		}
		catch (e) {
			errors.push(String(e.message || e).slice(0, 160));
		}
	}

	if (!servers.length)
		fail(errors[0] || 'Subscription contains no supported servers');

	return { servers, duplicates, errors };
}

function normalizeManual(input) {
	if (!input || ![ 'vless', 'vmess' ].includes(String(input.protocol || '').toLowerCase()))
		fail('Manual server protocol must be VLESS or VMess');

	return finishServer({
		protocol: String(input.protocol).toLowerCase(),
		userId: String(input.userId || ''),
		alterId: Number(input.alterId || 0),
		cipher: String(input.cipher || 'auto'),
		address: input.address,
		port: input.port,
		name: input.name,
		network: input.network,
		security: input.security,
		flow: input.flow || '',
		serverName: input.serverName || '',
		fingerprint: input.fingerprint || '',
		publicKey: input.publicKey || '',
		shortId: input.shortId || '',
		spiderX: input.spiderX || '',
		host: input.host || '',
		path: input.path || '',
		serviceName: input.serviceName || '',
		alpn: input.alpn || '',
		headerType: input.headerType || 'none',
		mode: input.mode || ''
	});
}

function mergeServers(previous, incoming, selectedId) {
	const old = new Map((previous || []).map(server => [ server.id, server ]));
	const servers = incoming.map(server => ({
		...server,
		favorite: !!old.get(server.id)?.favorite,
		latency: old.get(server.id)?.latency ?? null,
		availability: old.get(server.id)?.availability ?? 'unknown'
	}));
	const selected = servers.some(server => server.id === selectedId) ? selectedId : (servers[0]?.id || null);

	return { servers, selectedId: selected };
}

function toOutbound(server) {
	const users = server.protocol === 'vless'
		? { id: server.userId, encryption: 'none', ...(server.flow ? { flow: server.flow } : {}) }
		: { id: server.userId, alterId: Number(server.alterId || 0), security: server.cipher || 'auto' };
	const outbound = {
		protocol: server.protocol,
		settings: {
			vnext: [ { address: server.address, port: server.port, users: [ users ] } ]
		},
		streamSettings: {
			network: server.network === 'h2' ? 'http' : server.network,
			security: server.security
		}
	};
	const stream = outbound.streamSettings;

	if (server.security === 'tls') {
		stream.tlsSettings = {
			serverName: server.serverName || server.host || server.address,
			allowInsecure: false
		};
		if (server.fingerprint)
			stream.tlsSettings.fingerprint = server.fingerprint;
		if (server.alpn)
			stream.tlsSettings.alpn = server.alpn.split(',').map(value => value.trim()).filter(Boolean);
	}
	else if (server.security === 'reality') {
		stream.realitySettings = {
			serverName: server.serverName,
			fingerprint: server.fingerprint || 'chrome',
			publicKey: server.publicKey,
			shortId: server.shortId || ''
		};
		if (server.spiderX)
			stream.realitySettings.spiderX = server.spiderX;
	}

	switch (server.network) {
	case 'httpupgrade':
		stream.httpupgradeSettings = { path: server.path || '/' };
		if (server.host)
			stream.httpupgradeSettings.host = server.host;
		break;
	case 'ws':
		stream.wsSettings = { path: server.path || '/' };
		if (server.host)
			stream.wsSettings.headers = { Host: server.host };
		break;
	case 'grpc':
		stream.grpcSettings = { serviceName: server.serviceName || '' };
		if (server.host)
			stream.grpcSettings.authority = server.host;
		break;
	case 'http':
	case 'h2':
		stream.network = 'http';
		stream.httpSettings = { path: server.path || '/', host: server.host ? [ server.host ] : [] };
		break;
	case 'tcp':
		if (server.headerType === 'http')
			stream.tcpSettings = { header: { type: 'http' } };
		break;
	case 'xhttp':
		stream.xhttpSettings = { path: server.path || '/', host: server.host || '', mode: server.mode || 'auto' };
		break;
	case 'kcp':
		stream.kcpSettings = { header: { type: server.headerType || 'none' } };
		break;
	case 'quic':
		stream.quicSettings = { header: { type: server.headerType || 'none' } };
		break;
	}

	return outbound;
}

function replaceProxyOutbound(config, outbound) {
	if (!config || !Array.isArray(config.outbounds) || !outbound)
		fail('Invalid Xray configuration');

	const matches = config.outbounds.reduce((indexes, item, index) => {
		if (item && item.tag === 'proxy')
			indexes.push(index);
		return indexes;
	}, []);

	if (matches.length !== 1)
		fail('Xray configuration must contain exactly one proxy outbound');

	const updated = JSON.parse(JSON.stringify(config));
	updated.outbounds[matches[0]] = { ...JSON.parse(JSON.stringify(outbound)), tag: 'proxy' };
	return updated;
}

return baseclass.extend({
	parseLink,
	parseSubscription,
	normalizeManual,
	mergeServers,
	toOutbound,
	replaceProxyOutbound
});
