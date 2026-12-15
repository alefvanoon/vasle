'use strict';

import { access, lstat, mkdir, open, popen, readfile, unlink } from 'fs';
import { cursor } from 'uci';
import { init_action, init_enabled } from 'luci.sys';

const DATA_FILE = '/etc/vasle/data.json';
const X_CONFIG = '/etc/vasle/xray.json';
const BACKUP_DIR = '/root/vasle-backups';
const ARMAN_DIR = '/root/arman-vpn';
const ARMAN_BIN = `${ARMAN_DIR}/arman-vpn-core`;
const ARMAN_TOKEN = `${ARMAN_DIR}/user-data/local-api.token`;
const ARMAN_CONFIG = `${ARMAN_DIR}/user-data/config.json`;
const RPC_TIMEOUT = 30;
const PRIVATE_TMP_DIR = '/tmp/vasle-tmp';
const SENSITIVE_LOG_LINE = /['"]?(password|token|secret|private[_ -]?key|uuid|authorization|access[_ -]?token|refresh[_ -]?token|id[_ -]?token|client[_ -]?secret|auth(orization|entication)?|bearer|cookie|credential|api[_ -]?key|subscription[_ -]?url)['"]?\s*[:= ]/i;
let tempCounter = 0;

function shellquote(value) {
	return `'${replace(sprintf('%s', value), "'", "'\\''")}'`;
}

function readCommand(command) {
	let proc = popen(command);
	if (!proc)
		return '';
	let output = proc.read('all') || '';
	proc.close();
	return output;
}

function readJson(path, fallback) {
	let text = readfile(path);
	if (text == null || text == '')
		return fallback;
	try {
		return json(text);
	}
	catch (e) {
		return fallback;
	}
}

function privateTempDirectoryReady() {
	/*
	 * /tmp is intentionally shared and writable. Create a root-owned 0700
	 * subdirectory, then verify it without following a pre-existing symlink.
	 * Fail closed if another process pre-created an unsafe path.
	 */
	mkdir(PRIVATE_TMP_DIR, 448);
	let info = lstat(PRIVATE_TMP_DIR);
	return info && info.type == 'directory' && info.uid == 0 && info.mode == 448;
}

function openExclusiveTemp(directory, prefix, suffix) {
	for (let attempt = 0; attempt < 64; attempt++) {
		let path = `${directory}/${prefix}-${time()}-${tempCounter++}` + (suffix || '');
		/*
		 * Ucode fs.open() supports "x" for O_EXCL; with "w" this also
		 * uses O_CREAT. Existing files and symlinks are never truncated.
		 */
		let file = open(path, 'wx', 384);
		if (file)
			return { path, file };
	}

	return null;
}

function openExclusiveSibling(path, prefix) {
	for (let attempt = 0; attempt < 64; attempt++) {
		let tempPath = `${path}.${prefix}-${time()}-${tempCounter++}`;
		let file = open(tempPath, 'wx', 384);
		if (file)
			return { path: tempPath, file };
	}

	return null;
}

function writeOpenedTemp(temp, content) {
	let writeResult = temp.file.write(content);
	let flushResult = temp.file.flush();
	let closeResult = temp.file.close();
	/* Ucode strings and fs.file#write() count bytes, including UTF-8 bytes. */
	if (writeResult == null || writeResult != length(content) || flushResult != true || closeResult != true) {
		unlink(temp.path);
		return false;
	}

	return true;
}

function writePrivateTemp(content, prefix, suffix) {
	if (!privateTempDirectoryReady())
		return null;

	let temp = openExclusiveTemp(PRIVATE_TMP_DIR, prefix, suffix);
	if (!temp)
		return null;

	if (!writeOpenedTemp(temp, content))
		return null;

	return temp.path;
}

function atomicWrite(path, content) {
	/* Destination parents are fixed root-controlled paths. Keep the staging
	 * file alongside the destination for an atomic same-filesystem rename. */
	let temp = openExclusiveSibling(path, 'vasle-tmp');
	if (!temp)
		return false;

	if (!writeOpenedTemp(temp, content))
		return false;

	if (system(`/bin/mv -f ${shellquote(temp.path)} ${shellquote(path)}`) == 0)
		return true;

	unlink(temp.path);
	return false;
}

function saveJson(path, value) {
	return atomicWrite(path, sprintf('%J', value));
}

function curlConfigQuote(value) {
	value = replace(value, /\\/g, '\\\\');
	value = replace(value, /"/g, '\\"');
	return `"${value}"`;
}

function newData() {
	return { subscriptions: [], servers: [], selected_server: null, original_outbound: null, xray_options: null, xray_baseline: null };
}

function loadData() {
	let data = readJson(DATA_FILE, null);
	if (!data || type(data) != 'object')
		data = newData();
	if (type(data.subscriptions) != 'array')
		data.subscriptions = [];
	if (type(data.servers) != 'array')
		data.servers = [];
	// Older measurements only established ICMP reachability.
	if (data.latency_method != 'https-204') {
		for (let server in data.servers) {
			if (type(server) != 'object') continue;
			server.latency = null;
			server.availability = 'unknown';
		}
		data.latency_method = 'https-204';
	}
	if (!exists(data, 'selected_server'))
		data.selected_server = null;
	if (!exists(data, 'original_outbound'))
		data.original_outbound = null;
	if (!exists(data, 'xray_options'))
		data.xray_options = null;
	if (!exists(data, 'xray_baseline'))
		data.xray_baseline = null;
	return data;
}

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

function validDohEndpoint(value) {
	if (!validSubscriptionUrl(value) || match(value, /[?#]/))
		return false;
	let result = match(value, /^https:\/\/([A-Za-z0-9.-]+)(:([0-9]{1,5}))?(\/[^ ]*)?$/);
	if (!result || !validDnsHost(result[1]))
		return false;
	return !result[3] || (+result[3] >= 1 && +result[3] <= 65535);
}

function parseDnsHostPort(value, defaultPort) {
	let host = null, port = defaultPort || 53, uriHost = null;
	let result = match(value, /^\[([A-Fa-f0-9:]+)\](:([0-9]{1,5}))?$/);
	if (result) {
		host = result[1];
		uriHost = `[${host}]`;
		if (result[3]) port = +result[3];
	}
	else {
		result = match(value, /^([A-Za-z0-9.-]+)(:([0-9]{1,5}))?$/);
		if (!result)
			return null;
		host = result[1];
		uriHost = host;
		if (result[3]) port = +result[3];
	}
	if (!validDnsHost(host) || port < 1 || port > 65535)
		return null;
	return { address: host, uriHost, port };
}

function parseCsv(value, pattern, limit) {
	if (type(value) != 'string' || length(value) > 1024)
		return null;
	let values = [], seen = {};
	for (let item in split(value, ',')) {
		item = trim(item);
		if (!length(item))
			continue;
		if (length(item) > 256 || !match(item, pattern))
			return null;
		let key = lc(item);
		if (!exists(seen, key)) {
			seen[key] = true;
			push(values, item);
		}
		if (length(values) > limit)
			return null;
	}
	return values;
}

function validPortSelector(value) {
	if (type(value) != 'string' || !length(value) || length(value) > 128)
		return false;
	for (let item in split(value, ',')) {
		let part = trim(item), range = split(part, '-');
		if (length(range) < 1 || length(range) > 2)
			return false;
		for (let number in range)
			if (!match(number, /^[0-9]{1,5}$/) || +number < 1 || +number > 65535)
				return false;
		if (length(range) == 2 && +range[0] > +range[1])
			return false;
	}
	return true;
}

function parseRoutingDomains(value) {
	return parseCsv(value, /^(domain|full|geosite):[A-Za-z0-9._@*-]+$|^regexp:[A-Za-z0-9._\\*^$|()+?-]+$|^[A-Za-z0-9._@*-]+$/, 64);
}

function validRouteTarget(config, tag) {
	if (tag == 'vasle-dns' || type(tag) != 'string' || !match(tag, /^[A-Za-z0-9._-]{1,64}$/))
		return false;
	for (let outbound in config.outbounds)
		if (outbound.tag == tag)
			return true;
	return false;
}

function normalizeXrayOptions(input, config) {
	if (type(input) != 'object' || type(input.dns) != 'object' || type(input.routing) != 'object')
		return { error: 'DNS and routing settings are required' };
	let mode = input.dns.mode || 'current';
	if (!(mode in [ 'current', 'udp', 'tcp', 'tcp-local', 'doh', 'doh-local', 'doq-local' ]))
		return { error: 'Choose a supported DNS transport' };
	let queryStrategy = input.dns.queryStrategy || 'current';
	if (!(queryStrategy in [ 'current', 'UseIP', 'UseIPv4', 'UseIPv6', 'UseSystem' ]))
		return { error: 'Choose a valid DNS query strategy' };
	let servers = [], seenServers = {};
	let rawServers = input.dns.servers;
	if (type(rawServers) == 'string')
		rawServers = split(rawServers, '\n');
	if (type(rawServers) != 'array')
		return { error: 'DNS servers must be entered one per line' };
	for (let raw in rawServers) {
		if (type(raw) != 'string')
			return { error: 'DNS server entries must be text' };
		let value = trim(raw);
		if (!length(value))
			continue;
		if (length(value) > 512 || length(servers) >= 6)
			return { error: 'Enter at most six DNS servers, each no longer than 512 characters' };
		if (mode in [ 'doh', 'doh-local' ]) {
			if (!validDohEndpoint(value))
				return { error: 'DoH servers must be HTTPS URLs without a query string or fragment' };
		}
		else if (mode in [ 'udp', 'tcp', 'tcp-local' ] && !parseDnsHostPort(value))
			return { error: 'UDP and TCP DNS servers must be an IP address or hostname, optionally followed by :port' };
		else if (mode == 'doq-local' && !parseDnsHostPort(value, 853))
			return { error: 'DoQ servers must be an IP address or hostname, optionally followed by :port' };
		let key = lc(value);
		if (!exists(seenServers, key)) {
			seenServers[key] = true;
			push(servers, value);
		}
	}
	if (mode != 'current' && !length(servers))
		return { error: 'Enter at least one DNS server for the selected transport' };
	let strategy = input.routing.domainStrategy || 'current';
	if (!(strategy in [ 'current', 'AsIs', 'IPIfNonMatch', 'IPOnDemand' ]))
		return { error: 'Choose a valid routing domain strategy' };
	if (type(input.routing.rules) != 'array' || length(input.routing.rules) > 64)
		return { error: 'Routing rules must be a list of at most 64 entries' };
	let rules = [];
	for (let raw in input.routing.rules) {
		if (type(raw) != 'object')
			return { error: 'A routing rule is invalid' };
		let domains = parseCsv(raw.domain || '', /^(domain|full|geosite):[A-Za-z0-9._@*-]+$|^[A-Za-z0-9._@*-]+$/, 64);
		let ips = parseCsv(raw.ip || '', /^(geoip:[A-Za-z0-9_-]+|!?[A-Fa-f0-9:.]+(\/[0-9]{1,3})?)$/, 64);
		if (domains == null || ips == null)
			return { error: 'Use plain domains or domain:, full:, geosite: values; IP rules accept IP, CIDR, and geoip: values' };
		for (let item in ips) {
			if (match(item, /^geoip:/)) continue;
			let cidr = split(item, '/');
			let address = replace(cidr[0], /^!/, '');
			if (length(cidr) == 2 && +cidr[1] > (index(address, ':') >= 0 ? 128 : 32))
				return { error: 'An IP rule has an invalid CIDR prefix' };
		}
		let port = raw.port == null ? '' : (type(raw.port) == 'string' ? trim(raw.port) : 'invalid');
		if (length(port) && !validPortSelector(port))
			return { error: 'Port rules must be comma-separated ports or ranges from 1 to 65535' };
		let network = raw.network || '';
		if (!(network in [ '', 'tcp', 'udp', 'tcp,udp' ]))
			return { error: 'Network rules must be TCP, UDP, or TCP and UDP' };
		let outboundTag = raw.outboundTag || '';
		if (!validRouteTarget(config, outboundTag))
			return { error: 'Choose an outbound that exists in the current Xray config' };
		if (!length(domains) && !length(ips) && !length(port) && !length(network))
			return { error: 'Each routing rule needs at least one match field' };
		push(rules, {
			domain: join(',', domains), ip: join(',', ips), port,
			network, outboundTag
		});
	}
	return {
		dns: { mode, servers, queryStrategy },
		routing: { domainStrategy: strategy, rules }
	};
}

function xrayDnsServers(options) {
	let result = [];
	for (let value in options.dns.servers || []) {
		if (options.dns.mode in [ 'doh', 'doh-local' ]) {
			push(result, options.dns.mode == 'doh-local' ? replace(value, /^https:\/\//, 'https+local://') : value);
			continue;
		}
		let server = parseDnsHostPort(value, options.dns.mode == 'doq-local' ? 853 : 53);
		if (options.dns.mode in [ 'tcp', 'tcp-local' ])
			push(result, `${options.dns.mode == 'tcp-local' ? 'tcp+local' : 'tcp'}://${server.uriHost}:${server.port}`);
		else if (options.dns.mode == 'doq-local')
			push(result, `quic+local://${server.uriHost}:${server.port}`);
		else
			push(result, { address: server.address, port: server.port });
	}
	return result;
}

function protectedRoutingRule(rule) {
	if (rule.outboundTag in [ 'dns-out', 'vasle-dns' ] || (type(rule.inboundTag) == 'array' && rule.inboundTag[0] == 'vasle-dns-upstream'))
		return true;
	if ((rule.network == 'udp' || rule.network == 'tcp,udp') && (rule.port == 53 || rule.port == '53'))
		return true;
	if (rule.outboundTag != 'direct' || type(rule.ip) != 'array')
		return false;
	for (let item in rule.ip)
		if (lc(item) in [ 'geoip:private', '127.0.0.0/8', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '::1/128', 'fc00::/7', 'fe80::/10' ])
			return true;
	return false;
}

function xrayCustomRoutingRule(source) {
	let rule = { type: 'field', outboundTag: source.outboundTag };
	let domains = split(source.domain || '', ',');
	let ips = split(source.ip || '', ',');
	if (length(domains) && length(domains[0])) rule.domain = domains;
	if (length(ips) && length(ips[0])) rule.ip = ips;
	if (length(source.port || '')) rule.port = source.port;
	if (length(source.network || '')) rule.network = source.network;
	return rule;
}

function protectionRules(cfg) {
	let rules = [];
	if (cfg.monitor)
		push(rules, { type: 'field', inboundTag: [ 'vasle-health', 'vasle-health-secondary' ], outboundTag: 'proxy' });
	if (cfg.strict_dns) {
		push(rules, { type: 'field', inboundTag: [ 'vasle-transparent' ], network: 'tcp,udp', port: '53', outboundTag: 'vasle-dns' });
		push(rules, { type: 'field', inboundTag: [ 'vasle-dns-upstream' ], outboundTag: 'proxy' });
	}
	else {
		push(rules, { type: 'field', inboundTag: [ 'vasle-transparent' ], network: 'tcp,udp', port: '53', ip: [ 'geoip:private' ], outboundTag: 'vasle-dns' });
	}
	return rules;
}

function probeTargets() {
	return [
		{ tag: 'vasle-health', host: 'connectivitycheck.gstatic.com', port: 19091 },
		{ tag: 'vasle-health-secondary', host: 'cp.cloudflare.com', port: 19094 }
	];
}

function applyProtection(candidate) {
	let cfg = settings();
	if (cfg.tunnel_stats && (!candidate.api || candidate.api.tag == 'vasle-stats')) {
		candidate.api = { tag: 'vasle-stats', listen: '127.0.0.1:19095', services: [ 'StatsService' ] };
		candidate.stats = candidate.stats || {};
		candidate.policy = candidate.policy || {};
		let policy = candidate.policy.system || {};
		policy.statsOutboundUplink = true;
		policy.statsOutboundDownlink = true;
		candidate.policy.system = policy;
	} else if (!cfg.tunnel_stats && candidate.api?.tag == 'vasle-stats') {
		delete candidate.api;
		delete candidate.policy.system.statsOutboundUplink;
		delete candidate.policy.system.statsOutboundDownlink;
	}
	let targets = probeTargets();
	let tags = map(targets, t => t.tag);
	let inbounds = filter(candidate.inbounds || [], inbound => !(inbound.tag in tags));
	if (cfg.monitor)
		for (let target in targets)
			push(inbounds, {
				tag: target.tag, listen: '127.0.0.1', port: target.port, protocol: 'dokodemo-door',
				settings: { address: target.host, port: 443, network: 'tcp' }
			});
	candidate.inbounds = inbounds;
	// applyXrayOptions rebuilds the saved DNS baseline before each activation.
	let resolver = '1.1.1.1';
	candidate.outbounds = filter(candidate.outbounds || [], o => o.tag != 'vasle-dns');
	if (cfg.strict_dns) {
		// Avoid system and +local resolvers. Route Xray lookups through the
		// tagged rule and chain other record types through the same proxy.
		candidate.dns = { tag: 'vasle-dns-upstream', servers: [ resolver ] };
		push(candidate.outbounds, {
			tag: 'vasle-dns', protocol: 'dns',
			settings: { address: resolver, port: 53, nonIPQuery: 'skip' },
			streamSettings: { sockopt: { dialerProxy: 'proxy' } }
		});
	}
	else {
		// A private destination such as the DHCP router cannot be reached at
		// the exit. Relay the original DNS message without resolving it here.
		push(candidate.outbounds, {
			tag: 'vasle-dns', protocol: 'freedom',
			settings: { redirect: `${resolver}:53` },
			streamSettings: { sockopt: { dialerProxy: 'proxy' } }
		});
	}
	let reserved = protectionRules({ monitor: true, strict_dns: true });
	push(reserved, protectionRules({ strict_dns: false })[0]);
	push(reserved, { type: 'field', inboundTag: [ 'vasle-transparent' ], network: 'tcp,udp', port: '53', outboundTag: 'proxy' });
	push(reserved, { type: 'field', inboundTag: [ 'vasle-health' ], outboundTag: 'proxy' });
	let managed = map(reserved, r => sprintf('%J', r));
	let rules = protectionRules(cfg);
	for (let rule in candidate.routing?.rules || []) {
		if (!(sprintf('%J', rule) in managed))
			push(rules, rule);
	}
	candidate.routing = candidate.routing || {};
	candidate.routing.rules = rules;
}

function applyXrayOptions(candidate, data) {
	if (!data.xray_baseline?.captured || !data.xray_options)
		return;
	let baseline = data.xray_baseline;
	let options = data.xray_options;
	let dns = cloneJson(baseline.dns || {});
	if (options.dns.mode != 'current')
		dns.servers = xrayDnsServers(options);
	if (options.dns.queryStrategy != 'current')
		dns.queryStrategy = options.dns.queryStrategy;
	candidate.dns = dns;
	let routing = cloneJson(baseline.routing || {});
	let originalRules = type(routing.rules) == 'array' ? routing.rules : [];
	for (let override in options.routing.ruleOverrides || [])
		if (type(override.index) == 'int' && override.index >= 0 && override.index < length(originalRules) && type(override.rule) == 'object')
			originalRules[override.index] = cloneJson(override.rule);
	if (!length(options.routing.rules || []) && options.routing.domainStrategy == 'current') {
		candidate.routing = routing;
		return;
	}
	let protectedRules = [], existingRules = [];
	for (let rule in originalRules)
		push(protectedRoutingRule(rule) ? protectedRules : existingRules, rule);
	let customRules = [];
	for (let source in options.routing.rules || []) {
		push(customRules, xrayCustomRoutingRule(source));
	}
	let mergedRules = [];
	for (let rule in protectedRules) push(mergedRules, rule);
	for (let rule in customRules) push(mergedRules, rule);
	for (let rule in existingRules) push(mergedRules, rule);
	routing.rules = mergedRules;
	if (options.routing.domainStrategy != 'current')
		routing.domainStrategy = options.routing.domainStrategy;
	candidate.routing = routing;
}

function outboundTags(config) {
	let tags = [], seen = {};
	for (let outbound in config.outbounds || []) {
		let tag = outbound.tag;
		if (tag != 'vasle-dns' && type(tag) == 'string' && match(tag, /^[A-Za-z0-9._-]{1,64}$/) && !exists(seen, tag)) {
			seen[tag] = true;
			push(tags, tag);
		}
	}
	return tags;
}

function publicRoutingRule(rule) {
	let result = {};
	for (let key in [ 'type', 'domain', 'ip', 'port', 'network', 'protocol', 'inboundTag', 'source', 'user', 'attrs', 'outboundTag', 'balancerTag' ])
		if (exists(rule, key))
			result[key] = rule[key];
	return result;
}

function publicRouting(routing, data) {
	let rules = [], options = data.xray_options || defaultXrayOptions();
	let baseline = data.xray_baseline?.captured ? cloneJson(data.xray_baseline.routing?.rules || []) : cloneJson(routing?.rules || []);
	for (let override in options.routing?.ruleOverrides || [])
		if (type(override.index) == 'int' && override.index >= 0 && override.index < length(baseline) && type(override.rule) == 'object')
			baseline[override.index] = cloneJson(override.rule);
	let expected = [];
	for (let rule in protectionRules(settings()))
		push(expected, { rule, baselineIndex: null });
	let custom = options.routing?.rules || [];
	if (!length(custom) && options.routing?.domainStrategy == 'current') {
		for (let i = 0; i < length(baseline); i++)
			push(expected, { rule: baseline[i], baselineIndex: i });
	}
	else {
		for (let i = 0; i < length(baseline); i++)
			if (protectedRoutingRule(baseline[i]))
				push(expected, { rule: baseline[i], baselineIndex: i });
		for (let source in custom)
			push(expected, { rule: xrayCustomRoutingRule(source), baselineIndex: null });
		for (let i = 0; i < length(baseline); i++)
			if (!protectedRoutingRule(baseline[i]))
				push(expected, { rule: baseline[i], baselineIndex: i });
	}
	let matchesExpected = length(routing?.rules || []) == length(expected);
	if (matchesExpected)
		for (let i = 0; i < length(expected); i++)
			if (sprintf('%J', expected[i].rule) != sprintf('%J', routing.rules[i]))
				matchesExpected = false;
	for (let i = 0; i < length(routing?.rules || []); i++) {
		let rule = routing.rules[i], mapped = expected[i];
		let baselineIndex = mapped && sprintf('%J', mapped.rule) == sprintf('%J', rule) ? mapped.baselineIndex : null;
		let item = publicRoutingRule(rule);
		item.baselineIndex = baselineIndex;
		item.editable = matchesExpected && baselineIndex != null && !protectedRoutingRule(rule) && !!rule.outboundTag && !rule.balancerTag;
		item.protected = protectedRoutingRule(rule);
		push(rules, item);
	}
	return { domainStrategy: routing?.domainStrategy || 'AsIs', rules };
}

function noSecretServer(server) {
	let result = {};
	for (let key in [ 'id', 'subscription_id', 'name', 'protocol', 'address', 'port', 'network', 'security', 'latency', 'availability', 'favorite', 'selected', 'host', 'path', 'serverName', 'serviceName', 'fingerprint', 'flow', 'updated_at' ])
		if (exists(server, key))
			result[key] = server[key];
	return result;
}

function publicData(data) {
	let subscriptions = [];
	let servers = [];
	for (let item in data.subscriptions)
		push(subscriptions, {
			id: item.id,
			name: item.name,
			enabled: item.enabled,
			updated_at: item.updated_at,
			server_count: length(filter(data.servers, server => server.subscription_id == item.id)),
			has_url: !!item.url
		});
	for (let server in data.servers)
		push(servers, noSecretServer(server));
	let current = xrayConfig();
	return {
		subscriptions, servers, selected_server: data.selected_server,
		xray_options: data.xray_options || defaultXrayOptions(),
		active_routing: current ? publicRouting(current.config.routing, data) : { domainStrategy: null, rules: [] },
		outbound_tags: current ? outboundTags(current.config) : []
	};
}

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

function outboundFor(server) {
	let endpoint = resolveServerAddress(server.address);
	if (!endpoint)
		return { error: 'Could not resolve the Xray server hostname using WAN or router DNS' };

	let user;
	if (server.protocol == 'vless') {
		user = { id: server.userId, encryption: 'none' };
		if (server.flow)
			user.flow = server.flow;
	}
	else {
		user = { id: server.userId, alterId: +(server.alterId || 0), security: server.cipher || 'auto' };
	}
	let stream = { network: server.network == 'h2' ? 'http' : server.network, security: server.security };
	if (server.security == 'tls') {
		stream.tlsSettings = { serverName: server.serverName || server.host || server.address, allowInsecure: false };
		if (server.fingerprint)
			stream.tlsSettings.fingerprint = server.fingerprint;
		if (server.alpn)
			stream.tlsSettings.alpn = split(server.alpn, ',');
	}
	if (server.security == 'reality')
		stream.realitySettings = {
			serverName: server.serverName || '', fingerprint: server.fingerprint || 'chrome',
			publicKey: server.publicKey, shortId: server.shortId || '', spiderX: server.spiderX || ''
		};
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
		if (server.headerType == 'http')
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
	return {
		tag: 'proxy', protocol: server.protocol,
		settings: { vnext: [ { address: endpoint, port: server.port, users: [ user ] } ] },
		streamSettings: stream
	};
}

function prepareXrayBaseline(data) {
	if (!data.xray_baseline?.captured) {
		data.xray_baseline = {
			captured: true,
			dns: {},
			routing: {
				domainStrategy: 'IPIfNonMatch',
				rules: [
					{ type: 'field', ip: [ 'geoip:private' ], outboundTag: 'direct' },
					{ type: 'field', network: 'tcp,udp', outboundTag: 'proxy' }
				]
			}
		};
	}
	if (!data.xray_options)
		data.xray_options = defaultXrayOptions();
}

function defaultXrayConfig(proxy, data) {
	let c = cursor();
	let port = +(c.get('vasle', 'main', 'tproxy_port') || 12345);
	if (type(port) != 'int' || port < 1024 || port > 65535)
		return { error: 'The configured TProxy port is invalid' };
	prepareXrayBaseline(data);
	let candidate = {
		log: { loglevel: 'warning' },
		inbounds: [ {
			tag: 'vasle-transparent',
			port,
			protocol: 'dokodemo-door',
			settings: { network: 'tcp,udp', followRedirect: true },
			streamSettings: { sockopt: { tproxy: 'tproxy' } }
		} ],
		outbounds: [
			cloneJson(proxy),
			{ tag: 'direct', protocol: 'freedom' },
			{ tag: 'block', protocol: 'blackhole' }
		],
		dns: cloneJson(data.xray_baseline.dns || {}),
		routing: cloneJson(data.xray_baseline.routing || {})
	};
	applyXrayOptions(candidate, data);
	return candidate;
}

function restoreCandidate(previous, backup, routing) {
	if (!previous) {
		let stopped = stopTransparentProxy();
		if (stopped.error)
			return stopped;
		if (!unlink(X_CONFIG))
			return { error: 'Xray stopped, but the failed configuration could not be removed' };
		return { result: true };
	}
	let saved = readfile(backup);
	if (!saved || sprintf('%J', readJson(backup, null)) != sprintf('%J', previous.config) ||
	    !atomicWrite(X_CONFIG, saved) || readfile(X_CONFIG) != saved)
		return { error: 'Configuration recovery failed; inspect the last-good backup before reconnecting' };
	if (init_action('vasle-xray', 'restart') != 0 || !waitManagedXray())
		return { error: 'Previous configuration recovered, but Xray readiness could not be verified' };
	if (routing && !waitForRouting())
		return { error: 'Previous configuration recovered, but traffic interception could not be verified' };
	return { result: true };
}

function applyCandidate(candidate, forceRestart, selection) {
	applyProtection(candidate);
	let current = xrayConfig();
	let networkState = transparentState();
	if (networkState.partial)
		return { error: 'Vasle firewall state is inconsistent; restore networking before changing Xray' };
	if (current == null && access(X_CONFIG, 'r'))
		return { error: 'The existing Vasle Xray config is invalid or has no unique proxy outbound' };
	if (!selection && current != null && sprintf('%J', current.config) == sprintf('%J', candidate))
		return { result: true, changed: false, restarted: false };
	let serialized = sprintf('%J', candidate);
	let candidatePath = '/etc/vasle/xray-candidate.json';
	if (!atomicWrite(candidatePath, serialized))
		return { error: 'Could not write the candidate Xray config' };
	let binary = access('/usr/bin/xray', 'x') ? '/usr/bin/xray' : (access('/usr/libexec/vasle/xray', 'x') ? '/usr/libexec/vasle/xray' : null);
	if (binary == null) {
		unlink(candidatePath);
		return { error: 'Xray Core is not installed at a supported path' };
	}
	if (system(`${shellquote(binary)} run -test -c ${shellquote(candidatePath)} >/dev/null 2>&1`) != 0) {
		unlink(candidatePath);
		return { error: 'Xray rejected the candidate config; the active config was kept' };
	}
	let backup = `${BACKUP_DIR}/xray-last-good.json`;
	let hadConfig = current != null;
	if (hadConfig && system(`/bin/mkdir -p ${shellquote(BACKUP_DIR)} && /bin/cp -p ${shellquote(X_CONFIG)} ${shellquote(backup)} && /bin/chmod 600 ${shellquote(backup)}`) != 0) {
		unlink(candidatePath);
		return { error: 'Could not back up the active Xray config' };
	}
	let activeXray = serviceRunning('vasle-xray');
	let shouldRestart = activeXray || (forceRestart && settings().enabled && settings().provider != 'direct');
	if (networkState.active && shouldRestart && system('/usr/libexec/vasle/network stop >/dev/null 2>&1') != 0) {
		unlink(candidatePath);
		return { error: 'Could not safely suspend Vasle routing before the Xray change' };
	}
	if (system(`/bin/mv -f ${shellquote(candidatePath)} ${shellquote(X_CONFIG)}`) != 0) {
		unlink(candidatePath);
		if (networkState.active && (init_action('vasle', 'start') != 0 || !transparentState().active))
			return { error: 'Configuration installation failed and routing recovery could not be verified' };
		return { error: 'Could not atomically install the Xray config' };
	}
	let failure = null;
	let previousId = selection?.data?.selected_server;
	if (selection) {
		selection.data.selected_server = selection.id;
		if (!saveJson(DATA_FILE, selection.data))
			failure = 'Could not save the selected server';
	}
	if (!failure && shouldRestart && (init_action('vasle-xray', 'restart') != 0 || !waitManagedXray()))
		failure = 'Xray failed to restart';
	else if (!failure && networkState.active && shouldRestart && !waitForRouting())
		failure = 'Vasle routing failed after the Xray update';
	if (failure) {
		if (selection) {
			selection.data.selected_server = previousId;
			if (!saveJson(DATA_FILE, selection.data) && loadData().selected_server != previousId) {
				let stopped = stopTransparentProxy();
				return { error: failure + '; selection rollback failed. ' +
					(stopped.error || 'Interception stopped. Re-select a server before starting.') };
			}
		}
		let recovery = restoreCandidate(current, backup, networkState.active);
		if (recovery.error)
			return { error: failure + '; ' + recovery.error };
		return { error: failure + (hadConfig ? '; the previous config was restored' : '; the failed initial configuration was removed') };
	}
	return { result: true, changed: true, restarted: shouldRestart };
}

function applyOutbound(outbound, data, selection) {
	let current = xrayConfig();
	if (current == null) {
		data = data || loadData();
		let candidate = defaultXrayConfig(outbound, data);
		if (candidate.error)
			return candidate;
		if (!saveJson(DATA_FILE, data))
			return { error: 'Could not save the managed Xray baseline' };
		return applyCandidate(candidate, true, selection);
	}
	let candidate = cloneJson(current.config);
	candidate.outbounds[current.index] = outbound;
	applyXrayOptions(candidate, data || loadData());
	return applyCandidate(candidate, true, selection);
}

function saveXrayOptions(request) {
	let current = xrayConfig();
	if (current == null)
		return { error: 'The current Xray config has no unique proxy outbound' };
	let options = normalizeXrayOptions(request.args?.options, current.config);
	if (options.error)
		return options;
	let data = loadData(), previous = cloneJson(data);
	if (!data.xray_baseline?.captured) {
		data.xray_baseline = {
			captured: true,
			dns: exists(current.config, 'dns') ? cloneJson(current.config.dns) : {},
			routing: exists(current.config, 'routing') ? cloneJson(current.config.routing) : {}
		};
	}
	options.routing.ruleOverrides = request.args?.options?.routing?.restoreBaseline === true ? [] : cloneJson(data.xray_options?.routing?.ruleOverrides || []);
	data.xray_options = options;
	if (!saveJson(DATA_FILE, data))
		return { error: 'Could not save DNS and routing settings' };
	let candidate = cloneJson(current.config);
	applyXrayOptions(candidate, data);
	let result = applyCandidate(candidate, false);
	if (result.error) {
		if (!saveJson(DATA_FILE, previous))
			return { error: `${result.error}; saved settings could not be rolled back` };
		return result;
	}
	return { result: true, changed: !!result.changed, restarted: !!result.restarted };
}

function saveXrayRoutingRule(request) {
	let current = xrayConfig();
	if (current == null)
		return { error: 'The current Xray config has no unique proxy outbound' };
	let index = request.args?.index, input = request.args?.rule;
	if (type(index) != 'int' || index < 0 || type(input) != 'object')
		return { error: 'Select a valid existing Xray rule' };
	let data = loadData();
	if (data.xray_baseline?.captured) {
		let expected = cloneJson(current.config);
		applyXrayOptions(expected, data);
		applyProtection(expected);
		if (sprintf('%J', expected.routing || {}) != sprintf('%J', current.config.routing || {}))
			return { error: 'Xray routing changed outside Vasle; refresh the page before editing a rule' };
	}
	let baselineRules = data.xray_baseline?.captured ? data.xray_baseline.routing?.rules : current.config.routing?.rules;
	if (type(baselineRules) != 'array' || index >= length(baselineRules))
		return { error: 'The selected Xray rule no longer exists' };
	let original = baselineRules[index];
	if (type(original) != 'object' || protectedRoutingRule(original) || !original.outboundTag || original.balancerTag)
		return { error: 'This DNS, private-network, or balancer rule is protected from editing' };

	let domains = parseRoutingDomains(input.domain || '');
	let ips = parseCsv(input.ip || '', /^(geoip:[A-Za-z0-9_-]+|!?[A-Fa-f0-9:.]+(\/[0-9]{1,3})?)$/, 64);
	if (domains == null || ips == null)
		return { error: 'Enter valid domains, regexp: patterns, IP addresses, or CIDR ranges' };
	let port = input.port == null ? '' : (type(input.port) == 'string' ? trim(input.port) : 'invalid');
	if (length(port) && !validPortSelector(port))
		return { error: 'Ports must be comma-separated numbers or ranges from 1 to 65535' };
	let network = input.network || '';
	if (!(network in [ '', 'tcp', 'udp', 'tcp,udp' ]))
		return { error: 'Choose TCP, UDP, or TCP and UDP for the network' };
	let protocols = parseCsv(input.protocol || '', /^[A-Za-z0-9_-]+$/, 16);
	let inboundTags = parseCsv(input.inboundTag || '', /^[A-Za-z0-9._-]{1,64}$/, 16);
	if (protocols == null || inboundTags == null)
		return { error: 'Protocol and inbound tags contain invalid characters' };
	let outboundTag = input.outboundTag || '';
	if (!validRouteTarget(current.config, outboundTag))
		return { error: 'Choose an outbound that exists in the current Xray config' };
	if (!length(domains) && !length(ips) && !length(port) && !length(network) && !length(protocols) && !length(inboundTags) && !exists(original, 'source') && !exists(original, 'user') && !exists(original, 'attrs'))
		return { error: 'Keep at least one match condition in the rule' };
	let updated = {};
	let editable = [ 'domain', 'ip', 'port', 'network', 'protocol', 'inboundTag', 'outboundTag' ];
	for (let key in original)
		if (!(key in editable))
			updated[key] = original[key];
	if (length(domains)) updated.domain = domains;
	if (length(ips)) updated.ip = ips;
	if (length(port)) updated.port = port;
	if (length(network)) updated.network = network;
	if (length(protocols)) updated.protocol = protocols;
	if (length(inboundTags)) updated.inboundTag = inboundTags;
	updated.outboundTag = outboundTag;
	if (protectedRoutingRule(updated))
		return { error: 'DNS interception and private-network bypass rules remain protected' };

	let previous = cloneJson(data);
	if (!data.xray_baseline?.captured) {
		data.xray_baseline = {
			captured: true,
			dns: exists(current.config, 'dns') ? cloneJson(current.config.dns) : {},
			routing: exists(current.config, 'routing') ? cloneJson(current.config.routing) : {}
		};
		baselineRules = data.xray_baseline.routing.rules;
		original = baselineRules[index];
	}
	if (!data.xray_options)
		data.xray_options = defaultXrayOptions();
	if (type(data.xray_options.routing.ruleOverrides) != 'array')
		data.xray_options.routing.ruleOverrides = [];
	let overrides = [];
	for (let override in data.xray_options.routing.ruleOverrides)
		if (override.index != index)
			push(overrides, override);
	if (sprintf('%J', updated) != sprintf('%J', original))
		push(overrides, { index, rule: updated });
	data.xray_options.routing.ruleOverrides = overrides;
	if (!saveJson(DATA_FILE, data))
		return { error: 'Could not save the Xray routing rule' };
	let candidate = cloneJson(current.config);
	applyXrayOptions(candidate, data);
	let result = applyCandidate(candidate, false);
	if (result.error) {
		if (!saveJson(DATA_FILE, previous))
			return { error: `${result.error}; saved settings could not be rolled back` };
		return result;
	}
	return { result: true, changed: !!result.changed, restarted: !!result.restarted };
}

function redact(text) {
	let safeLines = [], privateKeyBlock = false;
	for (let line in split(text, '\n')) {
		if (privateKeyBlock) {
			if (match(line, /-----END [^-]*PRIVATE KEY-----/i))
				privateKeyBlock = false;
			continue;
		}

		if (match(line, /-----BEGIN [^-]*PRIVATE KEY-----/i)) {
			privateKeyBlock = true;
			push(safeLines, '[REDACTED PRIVATE KEY BLOCK]');
			continue;
		}

		if (match(line, SENSITIVE_LOG_LINE)) {
			push(safeLines, '[REDACTED SENSITIVE LOG ENTRY]');
			continue;
		}

		line = replace(line, /(vless|vmess):\/\/[^\s]+/ig, '$1://[REDACTED]');
		line = replace(line, /https?:\/\/[^\s]+/ig, '[URL REDACTED]');
		line = replace(line, /[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}/ig, '[ID REDACTED]');
		push(safeLines, line);
	}

	return join('\n', safeLines);
}

function armanRequest(method, path, body) {
	if (!armanAvailable())
		return { error: 'Arman VPN core is not installed' };
	let token = trim(readfile(ARMAN_TOKEN) || '');
	if (!length(token) || length(token) > 256)
		return { error: 'Arman VPN local API token is unavailable' };
	if (!match(path, /^\/api\/[A-Za-z0-9_/?=&.-]+$/) || !(method in [ 'GET', 'POST', 'DELETE' ]))
		return { error: 'Invalid Arman VPN API request' };
	let config = `header = ${curlConfigQuote(`X-Local-Token: ${token}`)}\nheader = "Content-Type: application/json"\nrequest = ${curlConfigQuote(method)}\nurl = ${curlConfigQuote(`http://127.0.0.1:10820${path}`)}\n`;
	if (method != 'GET')
		config += `data = ${curlConfigQuote(sprintf('%J', body || {}))}\n`;
	let tempPath = writePrivateTemp(config, 'arman-request');
	if (!tempPath)
		return { error: 'Could not create a private Firefox VPN request' };
	let response = readCommand(`/usr/bin/curl --silent --show-error --fail --max-time ${RPC_TIMEOUT} --config ${shellquote(tempPath)} 2>/dev/null`);
	unlink(tempPath);
	if (!length(response))
		return { error: 'Arman VPN did not return a response' };
	try {
		return json(response);
	}
	catch (e) {
		return { error: 'Arman VPN returned invalid JSON' };
	}
}

function tunnelCounters(output) {
	let response;
	try { response = json(output); } catch (e) { return null; }
	if (type(response?.stat) != 'array') return null;
	let result = {};
	for (let counter in response.stat) {
		let key = counter.name == 'outbound>>>proxy>>>traffic>>>uplink' ? 'upload' :
			counter.name == 'outbound>>>proxy>>>traffic>>>downlink' ? 'download' : null;
		if (!key) continue;
		let value = counter.value ?? 0;
		if (exists(result, key) || !match('' + value, /^[0-9]{1,16}$/) || +value > 9007199254740991) return null;
		result[key] = +value;
	}
	return exists(result, 'upload') && exists(result, 'download') ? result : null;
}

function status() {
	let data = loadData();
	let cfg = settings();
	let proxy = transparentState();
	let counters = null;
	if (cfg.tunnel_stats && cfg.provider == 'xray' && proxy.active && managedXrayRunning() &&
	    readJson(X_CONFIG, {})?.api?.tag == 'vasle-stats')
		counters = tunnelCounters(readCommand("/usr/bin/xray api statsquery --server=127.0.0.1:19095 -timeout 1 -pattern 'outbound>>>proxy>>>traffic>>>' 2>/dev/null"));
	let selected = null;
	for (let server in data.servers)
		if (server.id == data.selected_server)
			selected = { id: server.id, name: server.name, protocol: server.protocol, address: server.address, latency: server.latency, availability: server.availability };
	let wanStatus = readJson('/tmp/vasle-wan.json', null);
	if (wanStatus == null) {
		let output = readCommand("ubus call network.interface.wan status 2>/dev/null");
		try { wanStatus = json(output); } catch (e) { wanStatus = {}; }
	}
	let device = wanStatus?.device || 'wan';
	if (!match(device, /^[A-Za-z0-9._-]{1,32}$/)) device = 'wan';
	let rx = readfile(`/sys/class/net/${device}/statistics/rx_bytes`) || '0';
	let tx = readfile(`/sys/class/net/${device}/statistics/tx_bytes`) || '0';
	let uptimeText = readfile('/proc/uptime') || '0';
	let bootUptime = +(split(uptimeText, ' ')[0] || 0);
	let startedAt = cfg.started_at;
	let health = cfg.monitor ? readJson('/var/run/vasle/health.json', {}) : {};
	let ipCache = readJson('/tmp/vasle-public-ip.json', {});
	let privateReady = privateTempDirectoryReady();
	let app = privateReady ? readJson(PRIVATE_TMP_DIR + '/app-update.json', {}) : {};
	let packageState = privateReady ? trim(readfile(PRIVATE_TMP_DIR + '/package-state') || '') : '';
	let publicIP = null;
	if (cfg.public_ip) {
		if (ipCache.expires > time())
			publicIP = ipCache.value;
		else {
			publicIP = trim(readCommand('/usr/bin/curl --silent --fail --max-time 3 https://checkip.amazonaws.com 2>/dev/null'));
			if (publicIP && match(publicIP, /^[0-9a-fA-F:.]{3,45}$/))
				saveJson('/tmp/vasle-public-ip.json', { value: publicIP, expires: time() + 120 });
		}
	}
	if (publicIP && !match(publicIP, /^[0-9a-fA-F:.]{3,45}$/)) publicIP = null;
	return {
		provider: cfg.provider,
		app_version: trim(readfile('/usr/share/vasle/VERSION') || ''),
		app_updates: cfg.app_updates,
		app_prereleases: cfg.app_prereleases,
		app_release: { status: app?.status, version: app?.version, checked: app?.checked },
		package_state: packageState in [ 'running', 'complete', 'failed' ] ? packageState : null,
		strict_dns: cfg.strict_dns,
		kill_switch: cfg.kill_switch,
		monitor: cfg.monitor,
		fallback: cfg.fallback,
		guard: trim(readCommand('/usr/libexec/vasle/network guard 2>/dev/null')),
		health: selected && health.id == selected.id && health.started == startedAt ? health : {},
		proxy_router: cfg.proxy_router,
		autoconnect: cfg.autoconnect,
		auto_update: cfg.auto_update,
		refresh_hours: cfg.refresh_hours,
		public_ip_enabled: cfg.public_ip,
		uptime_seconds: proxy.active ? (startedAt ? max(0, time() - startedAt) : int(bootUptime)) : 0,
		selected,
		xray: { running: serviceRunning('vasle-xray'), enabled: init_enabled('vasle-xray') },
		transparent_proxy: { running: proxy.active, state: proxy.state, enabled: init_enabled('vasle') },
		firefox: { available: armanAvailable(), running: serviceRunning('arman-vpn'), enabled: init_enabled('arman-vpn') },
		traffic: { download: +trim(rx), upload: +trim(tx), interface: device },
		tunnel_stats: cfg.tunnel_stats,
		tunnel_traffic: counters,
		public_ip: publicIP
	};
}

function saveSubscription(request) {
	let args = request.args || {};
	let name = trim(args.name || '');
	let id = args.id || '';
	let url = trim(args.url || '');
	if (!validName(name, 80))
		return { error: 'Subscription name is required and must be under 80 characters' };
	if (length(url) && !validSubscriptionUrl(url))
		return { error: 'Subscription URL must use HTTPS and a valid host' };
	let data = loadData(), found = false;
	if (id && !validId(id))
		return { error: 'Invalid subscription ID' };
	if (!id)
		id = `sub-${time()}-${length(data.subscriptions) + 1}`;
	for (let sub in data.subscriptions) {
		if (sub.id != id)
			continue;
		sub.name = name;
		if (length(url))
			sub.url = url;
		sub.enabled = args.enabled !== false;
		found = true;
	}
	if (!found) {
		push(data.subscriptions, { id, name, url: length(url) ? url : null, enabled: args.enabled !== false, updated_at: 0 });
	}
	if (!saveJson(DATA_FILE, data))
		return { error: 'Could not save subscription data' };
	return { result: true, id };
}

function deleteSubscription(request) {
	let id = request.args?.id;
	if (!validId(id))
		return { error: 'Invalid subscription ID' };
	if (id == 'manual')
		return { error: 'The manual server group cannot be deleted' };
	let data = loadData();
	let selectedRemoved = false;
	for (let server in data.servers)
		if (server.id == data.selected_server && server.subscription_id == id)
			selectedRemoved = true;
	if (selectedRemoved) {
		let guard = checkSelectionLoss();
		if (guard.error)
			return guard;
	}
	data.subscriptions = filter(data.subscriptions, sub => sub.id != id);
	data.servers = filter(data.servers, server => server.subscription_id != id);
	if (data.selected_server && !length(filter(data.servers, server => server.id == data.selected_server)))
		data.selected_server = null;
	return saveJson(DATA_FILE, data) ? { result: true } : { error: 'Could not save subscription data' };
}

function replaceServers(request) {
	let args = request.args || {};
	let id = args.subscription_id;
	if (!validId(id) || type(args.servers) != 'array' || length(args.servers) > 2000)
		return { error: 'Invalid subscription server list' };
	let data = loadData(), found = false;
	for (let sub in data.subscriptions)
		if (sub.id == id) { sub.updated_at = time(); found = true; }
	if (!found)
		return { error: 'Subscription not found' };
	let prior = {}, priorIdentity = {};
	let otherIds = {};
	for (let server in data.servers)
		if (server.subscription_id == id)
			{ prior[server.id] = server; priorIdentity[identity(server)] = server; }
		else
			otherIds[server.id] = true;
	let kept = filter(data.servers, server => server.subscription_id != id);
	let seen = {}, seenIdentity = {}, accepted = 0;
	for (let input in args.servers) {
		let server = cleanServer(input);
		if (server == null)
			continue;
		let key = identity(server), previous = priorIdentity[key];
		if (previous) server.id = previous.id;
		else if (exists(prior, server.id) && server.id == data.selected_server)
			return { error: 'Selected server identity changed. Choose a different server before replacing it.' };
		if (exists(seen, server.id) || exists(otherIds, server.id) || exists(seenIdentity, key))
			continue;
		seen[server.id] = true;
		seenIdentity[key] = true;
		server.subscription_id = id;
		server.favorite = !!(previous || prior[server.id])?.favorite;
		server.latency = previous?.latency ?? null;
		server.availability = previous?.availability || 'unknown';
		push(kept, server);
		accepted++;
	}
	if (!accepted)
		return { error: 'No valid servers were supplied; the previous list was kept' };
	data.servers = kept;
	let selectionRetained = !!data.selected_server && length(filter(data.servers, server => server.id == data.selected_server));
	if (!selectionRetained)
		data.selected_server = data.servers[0].id;
	if (!selectionRetained) {
		let guard = checkSelectionLoss();
		if (guard.error)
			return guard;
	}
	return saveJson(DATA_FILE, data) ? { result: true, count: accepted } : { error: 'Could not save server list' };
}

const JOB_FILE = PRIVATE_TMP_DIR + '/refresh.json';

function currentJob() {
	if (!privateTempDirectoryReady()) return {};
	let job = readJson(JOB_FILE, {});
	if (job.running && time() - job.updated > 90)
		return { error: 'Subscription worker timed out' };
	return job;
}

function dashboardStatus() {
	let result = status();
	let job = currentJob();
	if (job.running)
		result.refresh = { completed: length(job.results), total: length(job.ids) };
	else if (job.token && length(job.ids) && time() >= job.updated && time() - job.updated <= 900)
		result.last_refresh = {
			completed: length(job.results), total: length(job.ids),
			failed: length(filter(job.results, item => !!item.error)),
			cancelled: !!job.cancelled
		};
	return result;
}

function startRefresh(id) {
	if (!privateTempDirectoryReady()) return { error: 'Private storage unavailable' };
	if (currentJob().running) return { error: 'A subscription update is already running' };
	let ids = [];
	for (let sub in loadData().subscriptions)
		if ((id ? sub.id == id : sub.enabled !== false) && validSubscriptionUrl(sub.url))
			push(ids, sub.id);
	if (id && !length(ids)) return { error: 'Subscription URL is missing or invalid' };
	let token = trim(readfile('/proc/sys/kernel/random/uuid') || '');
	let job = { token, ids, results: [], running: !!length(ids), updated: time(), single: !!id };
	if (!validId(token) || !saveJson(JOB_FILE, job)) return { error: 'Cannot create update job' };
	if (job.running && system(`/usr/bin/ucode /usr/share/rpcd/ucode/luci.vasle.uc refresh ${shellquote(token)} </dev/null >/dev/null 2>&1 &`) != 0) {
		unlink(JOB_FILE);
		return { error: 'Cannot launch subscription worker' };
	}
	return { token };
}

function refreshSubscription(request) {
	let id = request.args?.id;
	return validId(id) ? startRefresh(id) : { error: 'Invalid subscription ID' };
}

function refreshAll() {
	return startRefresh(null);
}

function refreshProgress(request) {
	let job = currentJob();
	if (job.error) return job;
	// Only write-authorized callers can resume polling the active job.
	if (request.args?.token === '')
		return { token: job.running ? job.token : '', running: !!job.running, total: length(job.ids || []), results: job.results || [] };
	if (!job.token || job.token != request.args?.token) return { error: 'Update expired or superseded' };
	return { running: job.running, cancelled: !!job.cancelled, results: job.results, total: length(job.ids) };
}

function cancelRefresh(request) {
	let job = currentJob();
	if (!job.token || job.token != request.args?.token || !job.running)
		return { error: 'No matching update in progress' };
	job.running = false;
	job.cancelled = true;
	job.updated = time();
	return saveJson(JOB_FILE, job) ? { result: true } : { error: 'Cannot cancel update' };
}

// Only rpcd writes the live database. The worker passes a private staging
// file back through local ubus. This method has no LuCI ACL grant.
function commitRefresh(request) {
	let job = currentJob(), token = request.args?.token;
	if (!job.running || token != job.token) return { error: 'Expired update' };
	let path = PRIVATE_TMP_DIR + '/stage-' + token;
	let stage = readJson(path, {});
	unlink(path);
	let id = job.ids[length(job.results)];
	if (stage.id != id) return { error: 'Unexpected update' };
	let result = { id, error: 'Subscription changed during update' };
	for (let sub in loadData().subscriptions) {
		if (sub.id != id || sub.url != stage.url || (!job.single && sub.enabled === false)) continue;
		if (stage.error) result = { id, error: stage.error };
		else {
			let saved = replaceServers({ args: { subscription_id: id, servers: stage.servers } });
			result = saved.error ? { id, error: saved.error } :
				{ id, count: saved.count, duplicates: stage.duplicates, invalid: stage.invalid };
		}
		break;
	}
	push(job.results, result);
	job.running = length(job.results) < length(job.ids);
	job.updated = time();
	return { result: saveJson(JOB_FILE, job) };
}

function runRefresh(token) {
	while (true) {
		let job = currentJob();
		if (!job.running || job.token != token) return;
		let id = job.ids[length(job.results)], stage = { id };
		for (let sub in loadData().subscriptions) {
			if (sub.id != id || !validSubscriptionUrl(sub.url)) continue;
			let feed = fetchSubscription(sub.url, 20);
			stage = length(feed) ? parseSubscriptionFeed(feed) : { error: 'Download failed or feed was empty' };
			stage.id = id;
			stage.url = sub.url;
			break;
		}
		let latest = currentJob();
		if (!latest.running || latest.token != token) return;
		let path = PRIVATE_TMP_DIR + '/stage-' + token;
		if (!saveJson(path, stage)) return;
		let payload = shellquote(sprintf('%J', { token }));
		let reply = readCommand(`/usr/bin/ubus call luci.vasle commitRefresh ${payload}`);
		unlink(path);
		if (!reply || !json(reply)?.result) return;
	}
}

function setFavorite(request) {
	let id = request.args?.id, favorite = request.args?.favorite;
	if (!validId(id) || type(favorite) != 'bool')
		return { error: 'Invalid favorite setting' };
	let data = loadData(), found = false;
	for (let server in data.servers)
		if (server.id == id) { server.favorite = favorite; found = true; }
	if (!found)
		return { error: 'Server not found' };
	return saveJson(DATA_FILE, data) ? { result: true } : { error: 'Could not save server list' };
}

function selectServer(request) {
	let id = request.args?.id;
	if (!validId(id))
		return { error: 'Invalid server ID' };
	let data = loadData(), server = null;
	for (let item in data.servers)
		if (item.id == id) server = item;
	if (!server || !validServer(server))
		return { error: 'Server not found or invalid' };
	if (settings().provider == 'firefox')
		return { error: 'Disconnect Firefox VPN before selecting an Xray server' };
	let outbound = outboundFor(server);
	if (outbound.error)
		return outbound;
	let selection = data.selected_server == id ? null : { data, id };
	return applyOutbound(outbound, data, selection);
}

function addManualServer(request) {
	let server = cleanServer(request.args?.server);
	if (server == null)
		return { error: 'Manual server profile is invalid' };
	let data = loadData(), found = false;
	for (let sub in data.subscriptions)
		if (sub.id == 'manual') found = true;
	if (!found)
		push(data.subscriptions, { id: 'manual', name: 'Manual servers', url: null, enabled: true, updated_at: time() });
	for (let existing in data.servers)
		if (existing.id == server.id)
			return { error: 'This server is already in the list' };
	server.subscription_id = 'manual';
	server.updated_at = time();
	server.availability = 'unknown';
	server.latency = null;
	push(data.servers, server);
	if (!data.selected_server) data.selected_server = server.id;
	return saveJson(DATA_FILE, data) ? { result: true } : { error: 'Could not save manual server' };
}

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
		if (wasActive && !waitForRouting()) {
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
			let ready = serviceRunning('vasle-xray')
				? init_action('vasle', 'start') == 0
				: init_action('vasle-xray', 'start') == 0 && waitManagedXray();
			state.status = ready && waitForRouting()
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
			state.status = init_action('vasle-xray', 'restart') == 0 && waitManagedXray() && waitForRouting()
				? recoveryStatus(state, 'Xray restarted') : 'Restart failed';
		}
	}
	return saveJson(path, state) ? { result: true } : { error: 'Could not record tunnel health' };
}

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

function firefoxStatus() {
	if (!armanAvailable())
		return { available: false, error: 'Optional Arman VPN core is not installed' };
	let result = armanRequest('GET', '/api/status');
	if (result.error)
		return { available: true, running: serviceRunning('arman-vpn'), error: result.error };
	let accountResult = armanRequest('GET', '/api/accounts');
	let accounts = accountResult.accounts || (type(accountResult) == 'array' ? accountResult : []);
	let safeAccounts = [];
	for (let account in accounts)
		push(safeAccounts, { email: account.email || '', status: account.status || '', reason: account.reason || '' });
	return {
		available: true,
		running: serviceRunning('arman-vpn'),
		accounts: safeAccounts,
		signed_in: length(safeAccounts) > 0,
		phase: result.state?.phase || 'unknown',
		message: result.state?.message || '',
		country: result.proxy?.country_name || '',
		city: result.proxy?.city_name || '',
		last_test: result.last_test || null
	};
}

function firefoxLocations() {
	let result = armanRequest('GET', '/api/locations');
	return result.error ? result : { locations: result };
}

function firefoxPower(request) {
	let on = request.args?.on;
	if (type(on) != 'bool')
		return { error: 'Invalid Firefox VPN power value' };
	return armanRequest('POST', '/api/power', { on });
}

function firefoxSignIn(request) {
	let email = request.args?.email, password = request.args?.password;
	if (type(email) != 'string' || length(email) > 254 || !match(email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/) || type(password) != 'string' || length(password) < 1 || length(password) > 1024)
		return { error: 'Enter a valid Firefox Account email and password' };
	return armanRequest('POST', '/api/signin', { email, password });
}

function firefoxSignInStatus(request) {
	let id = request.args?.id;
	if (!validId(id))
		return { error: 'Invalid sign-in session ID' };
	return armanRequest('GET', `/api/signin/${id}`);
}

function firefoxSignInAnswer(request) {
	let id = request.args?.id, value = request.args?.value;
	if (!validId(id) || type(value) != 'string' || length(value) > 4096)
		return { error: 'Invalid sign-in response' };
	return armanRequest('POST', `/api/signin/${id}`, { value });
}

function firefoxSelectLocation(request) {
	let country = request.args?.country;
	if (country != '' && country != 'fastest' && !match(country, /^[A-Z]{2}$/))
		return { error: 'Select a valid Firefox VPN location' };
	return armanRequest('POST', '/api/location', { country });
}

function packageChange(request) {
	let action = request.args?.action;
	let staged = action in [ 'update', 'rollback' ];
	if (!staged && !(action in [ 'check-update', 'update-online' ]))
		return { error: 'Invalid package action' };
	let cfg = settings();
	if (action != 'check-update' && (cfg.provider != 'direct' || cfg.enabled || managedXrayRunning() || transparentState().state != 'inactive'))
		return { error: 'Disconnect Vasle before changing packages' };
	if (!privateTempDirectoryReady())
		return { error: 'Cannot prepare private package status' };
	if (staged) {
		let dir = lstat('/root/vasle-releases/' + action);
		if (!dir || dir.type != 'directory' || dir.uid != 0 || dir.mode != 448)
			return { error: 'Stage a signed release in a private directory first' };
	}
	let state = PRIVATE_TMP_DIR + '/package-state';
	let info = lstat(state);
	if (info && trim(readfile(state) || '') == 'running' && time() - info.mtime < 600)
		return { error: 'A package change is already running' };
	if (!atomicWrite(state, 'running'))
		return { error: 'Cannot record package change' };
	if (staged)
		unlink(PRIVATE_TMP_DIR + '/app-update.json');
	// The package hook reloads rpcd. Run the fixed CLI operation independently.
	if (system(`(trap '' HUP; umask 077; if /usr/bin/vasle ${shellquote(action)}; then result=complete; else result=failed; fi; echo "$result" >${shellquote(state)}) </dev/null >/dev/null 2>&1 &`) != 0) {
		unlink(state);
		return { error: 'Could not start package change' };
	}
	return { result: true };
}

// Acquire once at the RPC boundary. Recovery and provider switches call
// internal functions directly and retain the same lock throughout rollback.
function exclusiveOperation(action) {
	return function(request) {
		let handle = open('/etc/vasle', 're');
		if (!handle)
			return { error: 'Cannot open Vasle settings directory', code: 'storage' };
		let result;
		try {
			if (!handle.lock('xn'))
				result = { error: 'Another Vasle operation is running. Retry shortly.', code: 'busy' };
			else
				result = action(request);
		}
		catch (e) {
			result = { error: 'Vasle operation interrupted. Check service status before retrying.', code: 'interrupted' };
		}
		handle.close();
		return result;
	};
}

const methods = {
	status: { call: dashboardStatus },
	getData: { call: function() { return publicData(loadData()); } },
	saveSubscription: { args: { id: '', name: '', url: '', enabled: true }, call: saveSubscription },
	deleteSubscription: { args: { id: 'id' }, call: deleteSubscription },
	refreshSubscription: { args: { id: 'id' }, call: refreshSubscription },
	refreshProgress: { args: { token: '' }, call: refreshProgress },
	cancelRefresh: { args: { token: '' }, call: cancelRefresh },
	commitRefresh: { args: { token: '' }, call: commitRefresh },
	refreshAll: { call: refreshAll },
	replaceServers: { args: { subscription_id: '', servers: [] }, call: replaceServers },
	setFavorite: { args: { id: '', favorite: true }, call: setFavorite },
	selectServer: { args: { id: 'id' }, call: selectServer },
	saveXrayOptions: { args: { options: {} }, call: saveXrayOptions },
	saveXrayRoutingRule: { args: { index: 0, rule: {} }, call: saveXrayRoutingRule },
	addManualServer: { args: { server: {} }, call: addManualServer },
	setProvider: { args: { provider: '' }, call: setProvider },
	serviceAction: { args: { action: '' }, call: serviceAction },
	setAutostart: { args: { enabled: true }, call: setAutostart },
	setProtection: { args: { strict_dns: false, kill_switch: false, monitor: false, fallback: '' }, call: setProtection },
	healthCheck: { call: healthCheck },
	setRouterProxy: { args: { enabled: true }, call: setRouterProxy },
	setPublicIp: { args: { enabled: true }, call: setPublicIp },
	setTunnelStats: { args: { enabled: false }, call: setTunnelStats },
	setPackageUpdates: { args: { mode: '', prereleases: false }, call: setPackageUpdates },
	packageChange: { args: { action: '' }, call: packageChange },
	setAutoUpdate: { args: { enabled: true, hours: 0 }, call: setAutoUpdate },
	testLatency: { args: { id: '' }, call: testLatency },
	diagnostics: { call: diagnostics },
	internetTest: { call: internetTest },
	logs: { call: logs },
	firefoxStatus: { call: firefoxStatus },
	firefoxLocations: { call: firefoxLocations },
	firefoxPower: { args: { on: true }, call: firefoxPower },
	firefoxSignIn: { args: { email: '', password: '' }, call: firefoxSignIn },
	firefoxSignInStatus: { args: { id: '' }, call: firefoxSignInStatus },
	firefoxSignInAnswer: { args: { id: '', value: '' }, call: firefoxSignInAnswer },
	firefoxSelectLocation: { args: { country: '' }, call: firefoxSelectLocation }
};

for (let name in [
	'setProvider', 'selectServer', 'serviceAction', 'setAutostart', 'setProtection',
	'healthCheck', 'setRouterProxy', 'saveXrayOptions', 'saveXrayRoutingRule',
	'firefoxPower', 'firefoxSelectLocation', 'saveSubscription', 'deleteSubscription',
	'replaceServers', 'setFavorite', 'addManualServer', 'testLatency', 'setAutoUpdate',
	'setPublicIp', 'setTunnelStats', 'setPackageUpdates', 'refreshAll', 'refreshSubscription', 'commitRefresh'
])
	methods[name].call = exclusiveOperation(methods[name].call);

if (global.ARGV?.[0] == 'refresh' && validId(global.ARGV[1]))
	runRefresh(global.ARGV[1]);

return { 'luci.vasle': methods };
