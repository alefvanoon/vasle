'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const source = fs.readFileSync('root/usr/share/rpcd/ucode/luci.vpn_manager', 'utf8');

test('Ucode subscription URL validation avoids unsupported regex syntax', () => {
	const match = source.match(/function validSubscriptionUrl\(value\) \{([\s\S]*?)\n\}/);
	assert.ok(match, 'URL validator exists');
	assert.doesNotMatch(match[1], /\(\?:/);
	assert.doesNotMatch(match[1], /\\s/);
});
