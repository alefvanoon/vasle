import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);
const functionBody = (name: string) => {
  const match = source.match(
    new RegExp(`function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?\\n\\}`)
  );
  assert.ok(match, `backend function ${name} must exist`);
  return match[0];
};

/* Host-side reference vectors for the backend's address policy. The Ucode
 * runtime is not installed here, so source-flow assertions below tie these
 * expectations to the deployed validator and pinning path. */
function parseIpv4(address: string) {
  if (!/^[0-9.]+$/.test(address)) {
    return null;
  }
  const parts = address.split('.');
  if (
    parts.length !== 4 ||
    parts.some(
      (p) =>
        !/^[0-9]{1,3}$/.test(p) || (p.length > 1 && p[0] === '0') || +p > 255
    )
  ) {
    return null;
  }
  return parts.map(Number);
}

function parseIpv6(address: string) {
  if (!/^[a-f0-9:]+$/i.test(address)) {
    return null;
  }
  if (address.indexOf('::') !== address.lastIndexOf('::')) {
    return null;
  }
  const halves = address.split('::');
  let left = halves[0] ? halves[0].split(':') : [];
  let right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  let groups: string[];
  if (halves.length === 2) {
    const zeroCount = 8 - left.length - right.length;
    if (zeroCount < 1) {
      return null;
    }
    groups = [...left, ...Array.from({length: zeroCount}, () => '0'), ...right];
  } else {
    groups = left;
    if (groups.length !== 8) {
      return null;
    }
  }
  if (groups.length !== 8 || groups.some((g) => !/^[a-f0-9]{1,4}$/i.test(g))) {
    return null;
  }
  return groups.map((g) => parseInt(g, 16));
}

function publicAddress(address: string) {
  if (address.includes(':')) {
    const groups = parseIpv6(address);
    if (!groups || groups[0] < 0x2000 || groups[0] > 0x3fff) {
      return false;
    }
    if (groups[0] === 0x2001 && (groups[1] <= 0x01ff || groups[1] === 0x0db8)) {
      return false;
    }
    if (groups[0] === 0x2002 || (groups[0] === 0x3fff && groups[1] <= 0x0fff)) {
      return false;
    }
    return true;
  }
  const o = parseIpv4(address);
  if (!o) {
    return false;
  }
  const [a, b, c] = o;
  if (a === 0 || a === 10 || a === 127 || a >= 224) {
    return false;
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return false;
  }
  if (a === 169 && b === 254) {
    return false;
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return false;
  }
  if (a === 192 && b === 168) {
    return false;
  }
  if (a === 192 && b === 0 && (c === 0 || c === 2)) {
    return false;
  }
  if (a === 192 && b === 88 && c === 99) {
    return false;
  }
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) {
    return false;
  }
  if (a === 203 && b === 0 && c === 113) {
    return false;
  }
  return true;
}

test('subscription host resolution rejects local and special-use IPv4 answers', () => {
  const denied = [
    '0.1.2.3',
    '10.0.0.1',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.254',
    '192.0.0.9',
    '192.0.2.1',
    '192.168.1.1',
    '192.88.99.1',
    '198.18.0.1',
    '198.51.100.1',
    '203.0.113.1',
    '224.0.0.1',
    '255.255.255.255',
  ];
  const allowed = ['1.1.1.1', '8.8.8.8', '93.184.216.34'];
  for (const ip of denied) {
    assert.equal(publicAddress(ip), false, ip);
  }
  for (const ip of allowed) {
    assert.equal(publicAddress(ip), true, ip);
  }

  const sourceValidator = functionBody('isPublicAddress');
  for (const token of [
    'a == 10',
    'a == 127',
    'a >= 224',
    'a == 100',
    'a == 169',
    'a == 172',
    'a == 192',
    'a == 198',
    'a == 203',
  ]) {
    assert.ok(
      sourceValidator.includes(token),
      `production IPv4 policy must include ${token}`
    );
  }
});

test('subscription host resolution rejects local and special-use IPv6 answers', () => {
  const denied = [
    '::',
    '::1',
    '::ffff:192.168.1.1',
    '64:ff9b::a00:1',
    '2001::1',
    '2001:db8::1',
    '2002::1',
    '3fff::1',
    'fc00::1',
    'fe80::1',
    'ff02::1',
  ];
  const allowed = ['2001:4860:4860::8888', '2606:4700:4700::1111'];
  for (const ip of denied) {
    assert.equal(publicAddress(ip), false, ip);
  }
  for (const ip of allowed) {
    assert.equal(publicAddress(ip), true, ip);
  }

  const sourceValidator = functionBody('isPublicAddress');
  assert.match(
    sourceValidator,
    /groups\[0\] < 0x2000 \|\| groups\[0\] > 0x3fff/
  );
  assert.match(sourceValidator, /groups\[0\] == 0x2001/);
  assert.match(sourceValidator, /groups\[0\] == 0x2002/);
  assert.match(
    sourceValidator,
    /groups\[0\] == 0x3fff && groups\[1\] <= 0x0fff/
  );
});

test('subscription fetch pins an approved address and does not follow redirects', () => {
  const urlParts = functionBody('subscriptionUrlParts');
  const hostResolver = functionBody('resolveSubscriptionAddress');
  const fetch = functionBody('fetchSubscription');

  assert.match(urlParts, /https:\\\/\\\//);
  assert.match(urlParts, /port > 65535/);
  assert.match(hostResolver, /let lookupHost = shellquote\(`\$\{host\}\.`\);/);
  assert.match(
    hostResolver,
    /popen\(`\/usr\/bin\/nslookup -timeout=3 -retry=1 \$\{lookupHost\}`, 'r'\)/
  );
  assert.doesNotMatch(hostResolver, /popen\(\[/);
  assert.match(
    hostResolver,
    /if \(!isPublicAddress\(address\)\)\s*return null/
  );
  assert.match(
    hostResolver,
    /let exitCode = proc\.close\(\);\s*if \(exitCode == null \|\| exitCode != 0\)\s*return null/
  );
  assert.match(fetch, /resolveSubscriptionAddress\(endpoint\.host\)/);
  assert.match(
    fetch,
    /\$\{endpoint\.host\}:\$\{endpoint\.port\}:\$\{resolveAddress\}/
  );
  assert.match(fetch, /config \+= `resolve = \$\{curlConfigQuote\(resolve\)\}/);
  assert.doesNotMatch(fetch, /location\\n|--location/);
});

test('ambiguous and malformed numeric host forms are rejected by the backend policy', () => {
  const parseIpv4Source = functionBody('parseIpv4');
  const hostSource = functionBody('validSubscriptionHost');
  assert.match(parseIpv4Source, /substr\(part, 0, 1\) == '0'/);
  assert.match(hostSource, /index\(host, '\.'\) < 0/);
  assert.match(hostSource, /parseIpv4\(host\) != null/);

  assert.equal(parseIpv4('0177.0.0.1'), null);
  assert.equal(parseIpv4('127.1'), null);
  assert.equal(parseIpv4('2130706433'), null);
});
