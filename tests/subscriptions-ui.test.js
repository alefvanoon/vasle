'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync('htdocs/luci-static/resources/view/vasle.js', 'utf8');
const calls = [];
const vlessLink = 'vless://11111111-2222-4333-8444-555555555555@example.com:443?type=tcp#Smoke';
let saveResponse = { result: true };

function rpcStub(options) {
	return function(...args) {
		calls.push({ method: options.method, args });
		switch (options.method) {
		case 'saveSubscription':
			return Promise.resolve(saveResponse);
		case 'refreshSubscription':
			return Promise.resolve(/^[A-Za-z0-9_-]{1,100}$/.test(args[0] || '')
				? { content: vlessLink }
				: { error: 'Invalid subscription ID' });
		case 'replaceServers':
			return Promise.resolve(/^[A-Za-z0-9_-]{1,100}$/.test(args[0] || '')
				? { result: true }
				: { error: 'Invalid subscription server list' });
		default:
			return Promise.resolve({});
		}
	};
}

function element(tag, attrs, children) {
	attrs = attrs || {};
	return {
		tag,
		attrs,
		children: children || [],
		value: attrs.value || '',
		placeholder: attrs.placeholder || ''
	};
}

function find(node, predicate) {
	if (!node || typeof node != 'object')
		return null;
	if (predicate(node))
		return node;
	for (const child of node.children || []) {
		const result = find(child, predicate);
		if (result)
			return result;
	}
	return null;
}

const view = {
	extend: function(methods) {
		function View() {}
		Object.assign(View.prototype, methods);
		return View;
	}
};
const rpc = { declare: rpcStub };
const ui = { addNotification() {} };
const poll = { add() {} };
const profile = {
	parseSubscription() { return { servers: [ { id: 'test-server' } ], duplicates: 0, errors: [] }; }
};
const View = vm.runInNewContext(`(function(view, rpc, ui, poll, profile, E) { ${source}\n})(view, rpc, ui, poll, profile, E)`, {
	view, rpc, ui, poll, profile, E: element,
	Promise, Date, Math, String, Number, Object, Array, RegExp, Error
});

function newView() {
	const instance = new View();
	instance.data = { subscriptions: [] };
	instance.editSubscription = null;
	instance.refreshAll = () => Promise.resolve();
	return instance;
}

function fill(control, value) {
	control.value = value;
	if (control.attrs.input)
		control.attrs.input({ target: control });
}

test('subscription name and URL survive a status redraw', () => {
	const instance = newView();
	let panel = instance.renderSubscriptions();
	fill(find(panel, node => node.tag == 'input' && node.placeholder == 'Subscription name'), 'My Provider');
	fill(find(panel, node => node.tag == 'input' && node.placeholder.startsWith('HTTPS subscription URL')), 'https://sub.example/feed');

	panel = instance.renderSubscriptions();
	assert.equal(find(panel, node => node.tag == 'input' && node.placeholder == 'Subscription name').value, 'My Provider');
	assert.equal(find(panel, node => node.tag == 'input' && node.placeholder.startsWith('HTTPS subscription URL')).value, 'https://sub.example/feed');
});

test('overview warns when firewall and routing health cannot be verified', () => {
	const instance = newView();
	instance.status = {
		provider: 'xray',
		xray: { running: true },
		transparent_proxy: { running: false, state: 'unhealthy' },
		selected: {}, traffic: {}
	};
	const panel = instance.renderOverview();
	const warning = find(panel, node => node.tag == 'p' && node.children[0] ==
		'Vasle cannot verify its firewall and routing state. Disconnect or restart was refused when cleanup could not be confirmed; check Logs & Diagnostics before changing providers.');
	assert.ok(warning);
});

test('new subscription sends and reuses a valid ID through refresh', async () => {
	calls.length = 0;
	const instance = newView();
	const panel = instance.renderSubscriptions();
	fill(find(panel, node => node.tag == 'input' && node.placeholder == 'Subscription name'), 'My Provider');
	fill(find(panel, node => node.tag == 'input' && node.placeholder.startsWith('HTTPS subscription URL')), 'https://sub.example/feed');
	const add = find(panel, node => node.tag == 'button' && node.children[0] == 'Add subscription and import feed');
	await add.attrs.click();

	const save = calls.find(call => call.method == 'saveSubscription');
	const refresh = calls.find(call => call.method == 'refreshSubscription');
	assert.match(save.args[0], /^sub-[A-Za-z0-9_-]+$/);
	assert.equal(refresh.args[0], save.args[0]);
});

test('does not refresh after the save RPC returns an ubus error code', async () => {
	calls.length = 0;
	saveResponse = 9;
	const instance = newView();
	const panel = instance.renderSubscriptions();
	fill(find(panel, node => node.tag == 'input' && node.placeholder == 'Subscription name'), 'My Provider');
	fill(find(panel, node => node.tag == 'input' && node.placeholder.startsWith('HTTPS subscription URL')), 'https://sub.example/feed');
	const add = find(panel, node => node.tag == 'button' && node.children[0] == 'Add subscription and import feed');
	await add.attrs.click();

	assert.equal(calls.some(call => call.method == 'refreshSubscription'), false);
	saveResponse = { result: true };
});
