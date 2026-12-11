'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const source = fs.readFileSync('root/usr/share/rpcd/ucode/luci.vpn_manager', 'utf8');

test('Xray candidate config filename keeps the JSON extension', () => {
	const match = source.match(/let candidatePath = '([^']+)'/);
	assert.ok(match, 'candidate config path exists');
	assert.match(match[1], /\.json$/);
});
