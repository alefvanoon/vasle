import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import type {RouterData, RouterStatus, Subscription} from '../frontend/rpc.js';

const source = fs.readFileSync(
  'htdocs/luci-static/resources/view/vasle.js',
  'utf8'
);
const calls: Array<{method: string; args: unknown[]}> = [];
let statusUnavailable = false;
let saveResponse: {result: boolean} | number = {result: true};

function rpcStub(options: {method: string}) {
  return (...args: unknown[]) => {
    calls.push({method: options.method, args});
    switch (options.method) {
      case 'diagnostics':
      case 'internetTest':
      case 'logs':
        return Promise.resolve({error: 'Diagnostic operation unavailable'});
      case 'testLatency':
        return Promise.resolve(
          args[0] === 'visible' ? {error: 'Busy'} : {latency: 10}
        );
      case 'status':
        return Promise.resolve(statusUnavailable ? {} : {provider: 'direct'});
      case 'saveSubscription':
        return Promise.resolve(saveResponse);
      case 'refreshSubscription':
        return Promise.resolve(
          /^[A-Za-z0-9_-]{1,100}$/.test(String(args[0] || ''))
            ? {token: 'fixture'}
            : {error: 'Invalid subscription ID'}
        );
      case 'refreshProgress':
        if (args[0] === '') return Promise.resolve({token: 'existing'});
        if (args[0] === 'existing') {
          const cancelled = calls.some(
            (c) => c.method === 'cancelRefresh' && c.args[0] === 'existing'
          );
          return Promise.resolve({
            running: !cancelled,
            cancelled,
            results: [],
            total: 2,
          });
        }
        return Promise.resolve({running: false, results: [{count: 1}]});
      case 'replaceServers':
        return Promise.resolve(
          /^[A-Za-z0-9_-]{1,100}$/.test(String(args[0] || ''))
            ? {result: true}
            : {error: 'Invalid subscription server list'}
        );
      default:
        return Promise.resolve({});
    }
  };
}

interface MockElement {
  addEventListener?(): void;
  remove?(): void;
  tag: string;
  attrs: MockAttributes;
  children: Array<MockElement | string>;
  value: string;
  placeholder: string;
}
interface MockAttributes {
  value?: string;
  placeholder?: string;
  input?: (event: {target: MockElement}) => void;
  click?: () => unknown;
}
interface TestView {
  renderDiagnostics(): MockElement;
  perform(promise: Promise<unknown>, message?: string): Promise<void>;
  renderServers(): MockElement;
  renderManualServerCard(): MockElement;
  serverFilters?: {
    search: string;
    sort: string;
    favorites: string;
    subscription: string;
  };
  render(values: unknown[]): MockElement;
  data: Pick<RouterData, 'subscriptions'>;
  editSubscription: Subscription | null;
  status: RouterStatus;
  tab: string;
  statusBadge?: {textContent: string};
  draw(): void;
  refreshStatus(): Promise<void>;
  refreshAll(): Promise<void>;
  renderOverview(): MockElement;
  renderSubscriptions(): MockElement;
}

function element(
  tag: string,
  attrs: MockAttributes,
  children: MockElement['children']
): MockElement {
  attrs = attrs || {};
  return {
    tag,
    attrs,
    children: children || [],
    value: attrs.value || '',
    placeholder: attrs.placeholder || '',
    remove() {},
    addEventListener() {},
  };
}

function find(
  node: MockElement | string,
  predicate: (node: MockElement) => boolean
): MockElement | null {
  if (!node || typeof node !== 'object') {
    return null;
  }
  if (predicate(node)) {
    return node;
  }
  for (const child of node.children || []) {
    const result = find(child, predicate);
    if (result) {
      return result;
    }
  }
  return null;
}

const view = {
  extend: (methods: object) => {
    function View() {}
    Object.assign(View.prototype, methods);
    return View;
  },
};
const rpc = {declare: rpcStub};
let notice: MockElement | undefined;
let resumePoll: (() => void) | undefined;
const ui = {
  addNotification(_: unknown, content: MockElement) {
    notice = content;
  },
};
const poll = {add() {}};
const profile = {
  parseSubscription(raw: string) {
    if (raw === 'invalid')
      return {servers: [], duplicates: 0, errors: ['invalid']};
    return {servers: [{id: 'test-server'}], duplicates: 0, errors: []};
  },
};
const View: new () => TestView = vm.runInNewContext(
  `(function(view, rpc, ui, poll, profile, E) { ${source}\n})(view, rpc, ui, poll, profile, E)`,
  {
    view,
    rpc,
    ui,
    poll,
    profile,
    E: element,
    document: {querySelector: () => true},
    window: {
      setTimeout(callback: () => void) {
        resumePoll = callback;
      },
    },
    Promise,
    Date,
    Math,
    String,
    Number,
    Object,
    Array,
    RegExp,
    Error,
  }
);

function newView() {
  const instance = new View();
  instance.data = {subscriptions: []};
  instance.editSubscription = null;
  instance.refreshAll = () => Promise.resolve();
  return instance;
}

test('failed actions preserve the error and never announce success or redraw', async () => {
  const instance = newView();
  let reloads = 0;
  instance.refreshAll = async () => {
    reloads++;
  };
  await instance.perform(Promise.resolve({result: false}), 'Saved');
  assert.equal(notice?.children[0], 'Operation failed');
  await instance.perform(
    Promise.resolve({result: false, error: 'Busy'}),
    'Saved'
  );
  assert.equal(notice?.children[0], 'Busy');
  assert.equal(reloads, 0);
  notice = undefined;
});

test('reload resumes the current job and cancels only its token', async () => {
  const instance = newView();
  instance.draw = () => {};
  let reloads = 0;
  instance.refreshAll = async () => {
    reloads++;
  };
  instance.render([
    {provider: 'direct', refresh: {completed: 0, total: 2}},
    {},
    {},
    {},
  ]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(notice);
  const cancel = find(notice, (item) => item.tag === 'button');
  assert.ok(cancel?.attrs.click);
  await cancel.attrs.click();
  assert.equal(calls.at(-1)?.method, 'cancelRefresh');
  assert.equal(calls.at(-1)?.args[0], 'existing');
  assert.ok(resumePoll);
  resumePoll();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(reloads, 1);
});

test('filtered ping only visits matching favorites in the selected subscription', async () => {
  const instance = newView();
  instance.renderManualServerCard = () => element('div', {}, []);
  instance.serverFilters = {
    search: ' WS ',
    sort: 'latency',
    favorites: 'only',
    subscription: 'a',
  };
  const base = {
    name: 'Sample',
    address: 'example.invalid',
    protocol: 'vless',
    network: 'ws',
    security: 'tls',
    port: 443,
    subscription_id: 'a',
    favorite: true,
  };
  Object.assign(instance.data, {
    subscriptions: [
      {id: 'a', name: 'First'},
      {id: 'b', name: 'Second'},
    ],
    servers: [
      {...base, id: 'visible'},
      {...base, id: 'hidden', favorite: false},
      {...base, id: 'other', subscription_id: 'b'},
      {...base, id: 'tcp', network: 'tcp'},
    ],
  });
  const panel = instance.renderServers();
  const ping = find(panel, (item) =>
    item.children.includes('Ping visible servers')
  );
  assert.ok(ping?.attrs.click);
  const start = calls.length;
  await ping.attrs.click();
  assert.equal(notice?.children[0], '1 of 1 latency tests failed');
  assert.deepEqual(
    calls
      .slice(start)
      .filter((call) => call.method === 'testLatency')
      .map((call) => call.args[0]),
    ['visible']
  );
});

test('polling preserves editable panels and avoids reloading server data', async () => {
  const instance = newView();
  let draws = 0;
  instance.draw = () => {
    draws++;
  };
  const start = calls.length;
  for (const tab of ['Settings', 'Subscriptions', 'Xray Servers']) {
    instance.tab = tab;
    await instance.refreshStatus();
  }
  assert.equal(draws, 0);
  assert.equal(calls.length - start, 3);
  instance.tab = 'Overview';
  await instance.refreshStatus();
  assert.equal(draws, 1);
});

test('polling marks stale status until a valid response arrives', async () => {
  const instance = newView();
  instance.tab = 'Settings';
  instance.statusBadge = {textContent: 'xray'};
  statusUnavailable = true;
  try {
    await instance.refreshStatus();
    assert.match(instance.statusBadge.textContent, /unavailable/);
  } finally {
    statusUnavailable = false;
  }
  await instance.refreshStatus();
  assert.equal(instance.statusBadge.textContent, 'direct');
});

function fill(control: MockElement | null, value: string) {
  assert.ok(control);
  control.value = value;
  if (control.attrs.input) {
    control.attrs.input({target: control});
  }
}

test('subscription name and URL survive a status redraw', () => {
  const instance = newView();
  let panel = instance.renderSubscriptions();
  fill(
    find(
      panel,
      (node) => node.tag === 'input' && node.placeholder === 'Subscription name'
    ),
    'My Provider'
  );
  fill(
    find(
      panel,
      (node) =>
        node.tag === 'input' &&
        node.placeholder.startsWith('HTTPS subscription URL')
    ),
    'https://sub.example/feed'
  );

  panel = instance.renderSubscriptions();
  assert.equal(
    find(
      panel,
      (node) => node.tag === 'input' && node.placeholder === 'Subscription name'
    )?.value,
    'My Provider'
  );
  assert.equal(
    find(
      panel,
      (node) =>
        node.tag === 'input' &&
        node.placeholder.startsWith('HTTPS subscription URL')
    )?.value,
    'https://sub.example/feed'
  );
});

test('overview warns when firewall and routing health cannot be verified', () => {
  const instance = newView();
  instance.status = {
    provider: 'xray',
    xray: {running: true},
    transparent_proxy: {running: false, state: 'unhealthy'},
    selected: {},
    traffic: {},
  };
  const panel = instance.renderOverview();
  const warning = find(
    panel,
    (node) =>
      node.tag === 'p' &&
      node.children[0] ===
        'Vasle cannot verify its firewall and routing state. Disconnect or restart was refused when cleanup could not be confirmed; check Logs & Diagnostics before changing providers.'
  );
  assert.ok(warning);
});

test('diagnostic actions surface failures without replacing displayed results', async () => {
  const instance = newView();
  let draws = 0;
  instance.draw = () => {
    draws++;
  };
  const panel = instance.renderDiagnostics();
  for (const name of [
    'Run DNS and service checks',
    'Test internet connection',
    'Load logs',
  ]) {
    const control = find(
      panel,
      (n) => n.tag === 'button' && n.children[0] === name
    );
    assert.ok(control?.attrs.click);
    await control.attrs.click();
    assert.equal(notice?.children[0], 'Diagnostic operation unavailable');
  }
  assert.equal(draws, 0);
});

test('invalid pasted feeds never change saved subscription data', async () => {
  calls.length = 0;
  const panel = newView().renderSubscriptions();
  fill(
    find(
      panel,
      (n) => n.tag === 'input' && n.placeholder === 'Subscription name'
    ),
    'Example'
  );
  fill(
    find(panel, (n) => n.tag === 'textarea'),
    'invalid'
  );
  const save = find(
    panel,
    (n) => n.children[0] === 'Add subscription and import feed'
  );
  assert.ok(save?.attrs.click);
  await save.attrs.click();
  assert.equal(notice?.children[0], 'No servers imported');
  assert.equal(calls.length, 0);
});

test('new subscription sends and reuses a valid ID through refresh', async () => {
  calls.length = 0;
  const instance = newView();
  const panel = instance.renderSubscriptions();
  fill(
    find(
      panel,
      (node) => node.tag === 'input' && node.placeholder === 'Subscription name'
    ),
    'My Provider'
  );
  fill(
    find(
      panel,
      (node) =>
        node.tag === 'input' &&
        node.placeholder.startsWith('HTTPS subscription URL')
    ),
    'https://sub.example/feed'
  );
  const add = find(
    panel,
    (node) =>
      node.tag === 'button' &&
      node.children[0] === 'Add subscription and import feed'
  );
  assert.ok(add?.attrs.click);
  await add.attrs.click();

  const save = calls.find((call) => call.method === 'saveSubscription');
  const refresh = calls.find((call) => call.method === 'refreshSubscription');
  assert.ok(save && refresh);
  assert.match(String(save.args[0]), /^sub-[A-Za-z0-9_-]+$/);
  assert.equal(refresh.args[0], save.args[0]);
  assert.equal(
    calls.find((c) => c.method === 'refreshProgress')?.args[0],
    'fixture'
  );
  assert.ok(!calls.some((c) => c.method === 'replaceServers'));
});

test('does not refresh after the save RPC returns an ubus error code', async () => {
  calls.length = 0;
  saveResponse = 9;
  const instance = newView();
  const panel = instance.renderSubscriptions();
  fill(
    find(
      panel,
      (node) => node.tag === 'input' && node.placeholder === 'Subscription name'
    ),
    'My Provider'
  );
  fill(
    find(
      panel,
      (node) =>
        node.tag === 'input' &&
        node.placeholder.startsWith('HTTPS subscription URL')
    ),
    'https://sub.example/feed'
  );
  const add = find(
    panel,
    (node) =>
      node.tag === 'button' &&
      node.children[0] === 'Add subscription and import feed'
  );
  assert.ok(add?.attrs.click);
  await add.attrs.click();

  assert.equal(
    calls.some((call) => call.method === 'refreshSubscription'),
    false
  );
  saveResponse = {result: true};
});

test('refreshes Firefox account and locations while its tab is open', async () => {
  calls.length = 0;
  const instance = newView();
  instance.tab = 'Firefox VPN';
  let draws = 0;
  instance.draw = () => {
    draws++;
  };
  await instance.refreshStatus();
  await instance.refreshStatus();
  assert.equal(draws, 0);
  assert.ok(calls.some(({method}) => method === 'firefoxStatus'));
  assert.ok(calls.some(({method}) => method === 'firefoxLocations'));
});
