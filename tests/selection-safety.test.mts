import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);

function functionBody(name: string) {
  const match = source.match(
    new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`)
  );
  assert.ok(match, `${name} function exists`);
  return match[0];
}

test('losing an active selected Xray profile safely stops interception and returns to direct mode', () => {
  const guard = functionBody('stopXrayBeforeSelectionLoss');
  assert.ok(
    guard.indexOf('stopTransparentProxy()') <
      guard.indexOf("setSetting('provider', 'direct')")
  );
  assert.match(guard, /setSetting\('autoconnect', '0'\)/);
  assert.match(guard, /syncBootProvider\('direct'\)/);
});

test('subscription deletion checks whether it removes the selected server before persisting', () => {
  const remove = functionBody('deleteSubscription');
  assert.ok(
    remove.indexOf('selectedRemoved') <
      remove.indexOf('stopXrayBeforeSelectionLoss()')
  );
  assert.ok(
    remove.indexOf('stopXrayBeforeSelectionLoss()') <
      remove.indexOf('saveJson(DATA_FILE, data)')
  );
});

test('subscription replacement preserves a selected ID or stops Xray before choosing a replacement', () => {
  const replace = functionBody('replaceServers');
  assert.match(replace, /selectionRetained/);
  assert.ok(
    replace.indexOf('stopXrayBeforeSelectionLoss()') <
      replace.indexOf('saveJson(DATA_FILE, data)')
  );
  assert.match(replace, /if \(!selectionRetained\)/);
});
