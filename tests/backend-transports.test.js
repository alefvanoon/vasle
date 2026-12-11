'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const source = fs.readFileSync('root/usr/share/rpcd/ucode/luci.vpn_manager', 'utf8');

test('backend accepts and emits Xray HTTPUpgrade transport settings', () => {
	assert.match(source, /server\.network in \[[^\]]*'httpupgrade'/);
	assert.match(source, /case 'httpupgrade':\s*stream\.httpupgradeSettings = \{ path: server\.path \|\| '\/' \};/);
});
