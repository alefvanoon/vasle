'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');

const cli = path.resolve(__dirname, '../root/usr/bin/vasle');

test('CLI help is self-contained and documents available and unavailable operations', () => {
	const result = spawnSync('/bin/sh', [cli, 'help'], { encoding: 'utf8' });
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /Vasle — OpenWrt VPN manager/);
	assert.match(result.stdout, /status/);
	assert.match(result.stdout, /update xray/);
	assert.match(result.stdout, /not available in this prerelease/);
});

test('CLI rejects unknown commands and unsupported updater actions with nonzero status', () => {
	for (const args of [['unknown'], ['update'], ['update', 'xray'], ['rollback'], ['restore', '/tmp/backup'], ['uninstall', '--invalid']]) {
		const result = spawnSync('/bin/sh', [cli, ...args], { encoding: 'utf8' });
		assert.notEqual(result.status, 0, args.join(' '));
		assert.match(result.stderr, /vasle: ERROR:/);
	}
});

test('CLI shell syntax parses', () => {
	const result = spawnSync('/bin/sh', ['-n', cli], { encoding: 'utf8' });
	assert.equal(result.status, 0, result.stderr);
});
