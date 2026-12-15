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
