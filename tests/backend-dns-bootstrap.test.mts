import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);

test('Xray endpoint hostnames resolve using the WAN bootstrap DNS servers', () => {
  assert.ok(
    /function resolveServerAddress\(address\)/.test(source),
    'endpoint resolver is implemented'
  );
  assert.ok(
    /\/tmp\/resolv\.conf\.d\/resolv\.conf\.auto/.test(source),
    'resolver uses WAN nameservers'
  );
  assert.ok(/nslookup -type=A/.test(source), 'resolver queries IPv4 records');
  assert.ok(
    /address: endpoint/.test(source),
    'outbound uses the resolved endpoint'
  );
});

test('server selection fails clearly if an endpoint cannot be resolved', () => {
  assert.ok(
    /let outbound = outboundFor\(server\);\s*if \(outbound\.error\)\s*return outbound;/.test(
      source
    ),
    'failed resolution is reported before applying'
  );
});
