import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const source = fs.readFileSync(
  'root/usr/share/rpcd/ucode/luci.vasle.uc',
  'utf8'
);

test('rpc temporary files use exclusive creation with restrictive permissions', () => {
  assert.match(source, /open\(path, 'wx', 384\)/);
  assert.match(source, /open\(tempPath, 'wx', 384\)/);
  assert.match(
    source,
    /function privateTempDirectoryReady\(\)[\s\S]*?mkdir\(PRIVATE_TMP_DIR, 448\)[\s\S]*?lstat\(PRIVATE_TMP_DIR\)[\s\S]*?info\.type == 'directory' && info\.uid == 0 && info\.mode == 448/
  );
  assert.match(
    source,
    /function atomicWrite\(path, content\)[\s\S]*?openExclusiveSibling\(path, 'vasle-tmp'\)/
  );
  assert.doesNotMatch(source, /open\([^\n]*, 'w'\)/);
  assert.doesNotMatch(
    source,
    /\/tmp\/(?:vpn-manager|vasle)-(?:subscription-fetch|arman-request)(?:['`])/
  );
});

test('a short write cannot be committed as an atomic config or curl file', () => {
  assert.match(source, /writeResult != length\(content\)/);
  assert.match(
    source,
    /writeResult == null \|\| writeResult != length\(content\) \|\| flushResult != true \|\| closeResult != true/
  );

  const utf8 = 'server-東京';
  assert.equal(Buffer.byteLength(utf8, 'utf8'), 13);
});

test('subscription and local API curl configurations use the private temp writer', () => {
  const subscription = source.match(
    /function fetchSubscription\([\s\S]*?\n}\n/
  );
  const localApi = source.match(/function armanRequest\([\s\S]*?\n}\n/);

  assert.ok(subscription);
  assert.ok(localApi);
  assert.match(
    subscription[0],
    /writePrivateTemp\(config, 'subscription-fetch'\)/
  );
  assert.match(subscription[0], /unlink\(path\)/);
  assert.match(localApi[0], /writePrivateTemp\(config, 'arman-request'\)/);
  assert.match(localApi[0], /unlink\(tempPath\)/);
});

test('exclusive create does not follow a pre-existing symbolic link', (t) => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'vasle-exclusive-open-')
  );
  t.after(() => fs.rmSync(directory, {recursive: true, force: true}));

  const target = path.join(directory, 'protected-target');
  const link = path.join(directory, 'exclusive-temp');
  fs.writeFileSync(target, 'unchanged');
  fs.symlinkSync(target, link);

  assert.throws(() => fs.openSync(link, 'wx', 0o600), {code: 'EEXIST'});
  assert.equal(fs.readFileSync(target, 'utf8'), 'unchanged');
});
