import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import type * as ProfileModule from '../frontend/profile.js';

const source = fs.readFileSync(
  'htdocs/luci-static/resources/vasle/profile.js',
  'utf8'
);
class LuCIBaseClass {}
const baseclass = {
  extend: (methods: typeof ProfileModule) => {
    class LuCIModule extends LuCIBaseClass {}
    Object.assign(LuCIModule.prototype, methods);
    return LuCIModule;
  },
};
const profileFactory = vm.runInNewContext(
  `(function (baseclass) { ${source}\n})(baseclass)`,
  {
    URL,
    TextDecoder,
    Uint8Array,
    atob,
    decodeURIComponent,
    encodeURIComponent,
    JSON,
    Math,
    String,
    Number,
    Error,
    Set,
    baseclass,
  }
);
const profile: typeof ProfileModule =
  typeof profileFactory === 'function' ? new profileFactory() : profileFactory;

const vlessLink =
  'vless://11111111-2222-4333-8444-555555555555@example.com:443?type=grpc&security=reality&sni=front.example&fp=chrome&pbk=AbC123&sid=0123&serviceName=%2Fedge&flow=xtls-rprx-vision#Example%20Node';
const vmessObject = {
  add: 'vmess.example',
  port: '8443',
  id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
  aid: '0',
  ps: 'VMess edge',
  net: 'ws',
  tls: 'tls',
  sni: 'cdn.example',
  host: 'cdn.example',
  path: '/v2',
};
const vmessLink = `vmess://${Buffer.from(JSON.stringify(vmessObject)).toString('base64')}`;
const vmessHttpUpgradeObject = {
  add: 'httpupgrade.example',
  port: '8443',
  id: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff',
  ps: 'VMess HTTPUpgrade',
  net: 'httpupgrade',
  tls: 'tls',
  sni: 'sni.example',
  host: 'cdn.example',
  path: '/edge',
};
const vmessHttpUpgradeLink = `vmess://${Buffer.from(JSON.stringify(vmessHttpUpgradeObject)).toString('base64')}`;

test('exports a LuCI class constructor', () => {
  assert.equal(typeof profileFactory, 'function');
  assert.ok(profileFactory.prototype instanceof LuCIBaseClass);
});

test('parses VLESS gRPC with REALITY fields and a decoded label', () => {
  const server = profile.parseLink(vlessLink);

  assert.equal(server.protocol, 'vless');
  assert.equal(server.name, 'Example Node');
  assert.equal(server.address, 'example.com');
  assert.equal(server.port, 443);
  assert.equal(server.network, 'grpc');
  assert.equal(server.security, 'reality');
  assert.equal(server.serviceName, '/edge');
  assert.equal(server.flow, 'xtls-rprx-vision');
  assert.equal(server.publicKey, 'AbC123');
  assert.equal(server.shortId, '0123');
});

test('parses VMess Base64 JSON into a normalized websocket/TLS profile', () => {
  const server = profile.parseLink(vmessLink);

  assert.equal(server.protocol, 'vmess');
  assert.equal(server.name, 'VMess edge');
  assert.equal(server.address, 'vmess.example');
  assert.equal(server.port, 8443);
  assert.equal(server.network, 'ws');
  assert.equal(server.security, 'tls');
  assert.equal(server.host, 'cdn.example');
  assert.equal(server.path, '/v2');
});

test('parses VMess HTTPUpgrade and builds Xray HTTPUpgrade settings', () => {
  const server = profile.parseLink(vmessHttpUpgradeLink);
  const outbound = profile.toOutbound(server);

  assert.equal(server.protocol, 'vmess');
  assert.equal(server.network, 'httpupgrade');
  assert.equal(server.security, 'tls');
  assert.equal(outbound.streamSettings.network, 'httpupgrade');
  assert.equal(outbound.streamSettings.httpupgradeSettings?.path, '/edge');
  assert.equal(
    outbound.streamSettings.httpupgradeSettings?.host,
    'cdn.example'
  );
});

test('decodes Base64 subscription feeds, removes duplicate nodes, and preserves selection/favorites', () => {
  const feed = Buffer.from(`${vlessLink}\n${vlessLink}\n${vmessLink}`).toString(
    'base64'
  );
  const parsed = profile.parseSubscription(feed);
  const previous = parsed.servers.map((server) => ({
    ...server,
    favorite: server.protocol === 'vmess',
  }));
  const selectedId = previous[1].id;
  const updated = profile.mergeServers(
    previous,
    profile.parseSubscription(feed).servers,
    selectedId
  );

  assert.equal(parsed.servers.length, 2);
  assert.equal(parsed.duplicates, 1);
  assert.equal(updated.selectedId, selectedId);
  assert.equal(updated.servers[1].favorite, true);
});

test('builds Xray outbounds without carrying subscription URLs', () => {
  const server = profile.parseLink(vlessLink);
  const outbound = profile.toOutbound(server);

  assert.equal(outbound.protocol, 'vless');
  assert.equal(outbound.settings.vnext[0].address, 'example.com');
  assert.equal(outbound.streamSettings.network, 'grpc');
  assert.equal(outbound.streamSettings.security, 'reality');
  assert.equal(outbound.streamSettings.realitySettings?.publicKey, 'AbC123');
  assert.equal(JSON.stringify(outbound).includes('vless://'), false);
});

test('replaces only the existing proxy outbound and keeps the routing/DNS architecture', () => {
  const original = {
    inbounds: [{tag: 'transparent', port: 12345}],
    outbounds: [
      {tag: 'proxy', protocol: 'vless'},
      {tag: 'direct', protocol: 'freedom'},
    ],
    routing: {rules: [{inboundTag: ['transparent'], outboundTag: 'proxy'}]},
    dns: {servers: ['192.0.2.1']},
  };
  const before = JSON.stringify(original);
  const updated = JSON.parse(
    JSON.stringify(
      profile.replaceProxyOutbound(
        original,
        profile.toOutbound(profile.parseLink(vlessLink))
      )
    )
  );

  assert.equal(updated.outbounds[0].tag, 'proxy');
  assert.equal(updated.outbounds[0].protocol, 'vless');
  assert.deepEqual(updated.inbounds, original.inbounds);
  assert.deepEqual(updated.routing, original.routing);
  assert.deepEqual(updated.dns, original.dns);
  assert.equal(JSON.stringify(original), before);
  assert.throws(
    () => profile.replaceProxyOutbound({outbounds: [{tag: 'direct'}]}, {}),
    /proxy outbound/i
  );
});

test('rejects malformed or unsafe server links', () => {
  assert.throws(
    () => profile.parseLink('vless://id@example.com:0?type=tcp'),
    /port/i
  );
  assert.throws(() => profile.parseLink('vmess://not-base64'), /VMess/i);
  assert.throws(
    () => profile.parseLink('vless://id@example.com:443?type=unknown'),
    /transport/i
  );
  assert.throws(
    () => profile.parseLink('trojan://id@example.com:443'),
    /protocol/i
  );
});
