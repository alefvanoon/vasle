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

test('selection loss cannot stop the VPN or release LAN protection', () => {
  const guard = functionBody('checkSelectionLoss');
  assert.match(guard, /network.state == 'inactive'/);
  assert.match(guard, /provider == 'direct'/);
  assert.doesNotMatch(
    guard,
    /stopTransparentProxy|releaseProtection|setSetting/
  );
});

test('subscription deletion checks whether it removes the selected server before persisting', () => {
  const remove = functionBody('deleteSubscription');
  assert.ok(
    remove.indexOf('selectedRemoved') < remove.indexOf('checkSelectionLoss()')
  );
  assert.ok(
    remove.indexOf('checkSelectionLoss()') <
      remove.indexOf('saveJson(DATA_FILE, data)')
  );
});

test('subscription replacement preserves a selected ID or checks safety before saving a replacement', () => {
  const replace = functionBody('replaceServers');
  assert.match(replace, /selectionRetained/);
  assert.ok(
    replace.indexOf('checkSelectionLoss()') <
      replace.indexOf('saveJson(DATA_FILE, data)')
  );
  assert.match(replace, /if \(!selectionRetained\)/);
});
