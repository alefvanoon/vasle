'use strict';
import { popen, open, readfile } from 'fs';

let stage = global.ARGV?.[0] == 'stage';
let destinations = {
	'etc/config/vasle': 'vasle',
	'etc/vasle/data.json': 'data.json',
	'etc/vasle/xray.json': 'xray.json'
};

// Inspect raw headers. Never pass archive-controlled paths to a filesystem API.
let input = popen('gzip -dc 2>/dev/null', 'r');
let allowed = {
	'etc/config/vasle': 65536,
	'etc/vasle/data.json': 4194304,
	'etc/vasle/xray.json': 1048576
};
let seen = {};
function requireValid(value) {
	if (!value) die('Invalid Vasle archive');
}
function octal(header, start, size) {
	let field = substr(header, start, size);
	let digits = '';
	for (let i = 0; i < size; i++) {
		let byte = ord(field, i);
		if (!byte || byte == 32) {
			for (; i < size; i++)
				requireValid(ord(field, i) == 0 || ord(field, i) == 32);
			break;
		}
		requireValid(byte >= 48 && byte <= 55);
		digits += substr(field, i, 1);
	}
	requireValid(length(digits));
	return int(digits, 8);
}
function zeroes(block) {
	for (let i = 0; i < length(block); i++)
		if (ord(block, i)) return false;
	return true;
}
let end = 0;
while (true) {
	let header = input.read(512);
	if (!length(header)) break;
	requireValid(length(header) == 512);
	if (zeroes(header)) {
		requireValid(++end <= 40);
		continue;
	}
	requireValid(!end && substr(header, 257, 5) == 'ustar');
	requireValid(ord(header, 156) == 48 && zeroes(substr(header, 157, 100)));
	requireValid(zeroes(substr(header, 345)));
	let sum = 0;
	for (let i = 0; i < 512; i++)
		sum += (i >= 148 && i < 156) ? 32 : ord(header, i);
	requireValid(sum == octal(header, 148, 8));
	let n = index(header, chr(0));
	requireValid(n > 0 && n < 100 && zeroes(substr(header, n, 100 - n)));
	let name = substr(header, 0, n);
	let size = octal(header, 124, 12);
	requireValid(name in allowed && !seen[name] && size > 0 && size <= allowed[name]);
	seen[name] = true;
	let output = stage ? open(destinations[name], 'wx', 384) : null;
	requireValid(!stage || output);
	while (size > 0) {
		let block = input.read(512);
		requireValid(length(block) == 512 && (size >= 512 || zeroes(substr(block, size))));
		if (stage) {
			let bytes = min(512, size);
			requireValid(output.write(substr(block, 0, bytes)) == bytes);
		}
		size -= 512;
	}
	if (stage) requireValid(output.flush() && output.close());
}
requireValid(input.close() === 0 && end >= 2 && seen['etc/config/vasle'] && seen['etc/vasle/data.json']);
if (stage) {
	let data = json(readfile('data.json'));
	requireValid(type(data) == 'object' && type(data.subscriptions) == 'array' && type(data.servers) == 'array');
	let ids = {};
	for (let sub in data.subscriptions) {
		requireValid(type(sub.id) == 'string' && match(sub.id, /^[A-Za-z0-9_-]{1,100}$/) && !exists(ids, sub.id));
		requireValid(type(sub.name) == 'string' && length(sub.name) && (sub.url == null || (type(sub.url) == 'string' && match(sub.url, /^https:\/\//))));
		ids[sub.id] = true;
	}
	let servers = {};
	for (let server in data.servers) {
		requireValid(type(server.id) == 'string' && match(server.id, /^[A-Za-z0-9_-]{1,100}$/) && !exists(servers, server.id));
		requireValid(exists(ids, server.subscription_id) && server.protocol in ['vmess','vless'] && type(server.address) == 'string' && length(server.address));
		requireValid(+server.port > 0 && +server.port <= 65535 && type(server.userId) == 'string' && length(server.userId));
		servers[server.id] = true;
	}
	requireValid(data.selected_server == null || exists(servers, data.selected_server));
}
print('Archive paths and structure verified\n');
