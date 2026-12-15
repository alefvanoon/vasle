'use strict';

import { open, lstat, mkdir, readfile, rename, writefile } from 'fs';
import { cursor } from 'uci';

// Only select a version. Release URLs, commands and keys never come from the API.
function versionParts(value) {
	if (type(value) != 'string' || !match(value, /^(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})$/))
		return null;
	return split(value, '.');
}

function newer(version, current) {
	let a = versionParts(version), b = versionParts(current);
	if (!a || !b) return false;
	for (let i = 0; i < 3; i++)
		if (+a[i] != +b[i]) return +a[i] > +b[i];
	return false;
}

function latestRelease(releases, distro, manager, previews) {
	if (type(releases) != 'array') die('Invalid release list');
	let manifest = `vasle-manifest-${manager}-${distro}.txt`;
	let suffix = manager == 'apk' ? 'apk' : 'ipk';
	let best = null;
	for (let entry in releases) {
		if (type(entry) != 'object' || entry.draft !== false || type(entry.prerelease) != 'bool' ||
		    (entry.prerelease && !previews) || type(entry.tag_name) != 'string' ||
		    substr(entry.tag_name, 0, 1) != 'v' || type(entry.assets) != 'array') continue;
		let version = substr(entry.tag_name, 1);
		if (!versionParts(version) || (best && !newer(version, best))) continue;
		let names = map(entry.assets, item => item?.name);
		if (!(manifest in names) || !((manifest + '.sig') in names) || !('vasle-usign.pub' in names) ||
		    (manager == 'apk' && !('vasle-apk.pem' in names)) ||
		    !(`luci-app-vasle_${version}-openwrt-${distro}_all.${suffix}` in names)) continue;
		best = version;
	}
	return best;
}

const dir = '/tmp/vasle-tmp';
const state = dir + '/app-update.json';
const action = global.ARGV[0];
const repo = 'alefvanoon/vasle';

function report(status, version) {
	let data = sprintf('%J', { status, version, checked: time() });
	if (writefile(state + '.new', data) != length(data) || !rename(state + '.new', state))
		die('Cannot save release status');
	printf('Vasle: %s%s\n', status, version ? ' v' + version : '');
}

function policy() {
	let c = cursor();
	return {
		mode: c.get('vasle', 'main', 'app_updates') || 'manual',
		previews: c.get('vasle', 'main', 'app_prereleases') == '1'
	};
}

function run() {
	let scheduled = action == 'scheduled-update', cfg = policy();
	if (scheduled && !(cfg.mode in [ 'check', 'install' ])) return 0;
	let current = trim(readfile('/usr/share/vasle/VERSION') || '');
	let distro = match(readfile('/etc/openwrt_release') || '', /(^|\n)DISTRIB_RELEASE=['"]?([0-9.]+)['"]?(\n|$)/);
	if (!versionParts(current) || !distro) die('Unsupported version');
	let manager = system('command -v apk >/dev/null') == 0 ? 'apk' : 'opkg';
	report('checking');
	if (system(`curl -q -fsS --proto '=https' --connect-timeout 8 --max-time 30 --max-filesize 2097152 -o releases.json 'https://api.github.com/repos/${repo}/releases?per_page=30'`) != 0)
		die('Release lookup failed');
	let latest = latestRelease(json(readfile('releases.json')), distro[2], manager, cfg.previews);
	if (!latest || !newer(latest, current)) {
		report(latest ? 'current' : 'unavailable', current);
		return 0;
	}
	report('available', latest);
	if (action == 'check-update' || (scheduled && cfg.mode != 'install')) return 0;

	// Leave other operations free during discovery. Recheck policy and take the
	// same lock as staged updates before the installer checks service state.
	let lock = open('/etc/vasle', 're');
	if (!lock || !lock.lock('xn')) {
		report('deferred', latest);
		return scheduled ? 0 : 1;
	}
	let now = policy();
	if (now.previews != cfg.previews || (scheduled && now.mode != 'install')) return 0;
	if (scheduled && system('[ "$(uci -q get vasle.main.provider)" = direct ] && [ "$(uci -q get vasle.main.enabled)" = 0 ] && [ "$(/usr/libexec/vasle/network status)" = inactive ] && [ "$(/usr/libexec/vasle/network guard)" = inactive ]') != 0) {
		report('deferred', latest);
		return 0;
	}
	report('installing', latest);
	if (system(`VASLE_RELEASE_BASE_URL= VASLE_REPOSITORY=${repo} sh ./installer --yes --online-update --version ${latest}`) != 0) {
		report('install_failed', latest);
		return 1;
	}
	report('installed', latest);
	return 0;
}

if (!(action in [ 'check-update', 'update-online', 'scheduled-update' ])) exit(1);
mkdir(dir, 448);
let info = lstat(dir);
if (!info || info.type != 'directory' || info.mode != 448 || info.uid != 0) exit(1);
let job = open(dir, 're');
if (!job || !job.lock('xn')) exit(1);
try {
	exit(run());
}
catch (e) {
	report('check_failed');
	exit(1);
}
