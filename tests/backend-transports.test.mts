import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);

test('backend accepts and emits Xray HTTPUpgrade transport settings', () => {
  assert.match(source, /server\.network in \[[^\]]*'httpupgrade'/);
  assert.match(
    source,
    /case 'httpupgrade':\s*stream\.httpupgradeSettings = \{ path: server\.path \|\| '\/' \};/
  );
});
