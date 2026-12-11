import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);
const view = fs.readFileSync(
  'htdocs/luci-static/resources/view/vasle.js',
  'utf8'
);

test('DoH validator dependencies are declared before the DNS options validator', () => {
  const subscriptionUrlValidator = source.indexOf(
    'function validSubscriptionUrl('
  );
  const dohValidator = source.indexOf('function validDohEndpoint(');
  const optionsValidator = source.indexOf('function normalizeXrayOptions(');

  assert.notEqual(subscriptionUrlValidator, -1);
  assert.ok(subscriptionUrlValidator < dohValidator);
  assert.ok(dohValidator < optionsValidator);
});

test('getData exposes sanitized active Xray routing rules', () => {
  assert.match(source, /function publicRoutingRule\(rule\)/);
  assert.match(
    source,
    /active_routing: current \? publicRouting\(current\.config\.routing, data\)/
  );
  assert.match(
    source,
    /for \(let key in \[ 'type', 'domain', 'ip', 'port', 'network', 'protocol', 'inboundTag'/
  );
});

test('existing editable Xray rules use protected candidate-backed save logic', () => {
  assert.match(source, /function saveXrayRoutingRule\(request\)/);
  assert.match(source, /protectedRoutingRule\(original\)/);
  assert.match(
    source,
    /applyXrayOptions\(candidate, data\);\s*let result = applyCandidate\(candidate, false\)/
  );
  assert.match(source, /ruleOverrides/);
  assert.match(view, /saveXrayRoutingRule: call\('saveXrayRoutingRule'/);
  assert.match(view, /renderXrayRoutingRuleEditor/);
  assert.match(view, /Saving this rule restarts Xray/);
  assert.match(
    source,
    /if \(!length\(options\.routing\.rules \|\| \[\]\) && options\.routing\.domainStrategy == 'current'\) \{\s*candidate\.routing = routing;/
  );
  assert.match(source, /matchesExpected && baselineIndex != null/);
});
