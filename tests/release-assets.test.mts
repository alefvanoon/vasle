import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';

for (const [manager, format] of [
  ['apk', 'apk'],
  ['opkg', 'ipk'],
] as const) {
  test('installer accepts generated ' + manager + ' metadata', (t) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'vasle-assets-'));
    t.after(() => rmSync(dir, {recursive: true, force: true}));
    const pkg = path.join(dir, 'sample.' + format);
    writeFileSync(pkg, 'fixture');
    const profiles = path.join(dir, 'targets');
    writeFileSync(profiles, '1.2.3 ' + manager + ' 100 200');
    const build = spawnSync(
      'sh',
      ['tools/release-assets.sh', '1.2.3', pkg, dir, profiles],
      {timeout: 10000, encoding: 'utf8'}
    );
    assert.equal(build.status, 0, build.stderr);
    const installer = readFileSync('install.sh', 'utf8');
    const validation = installer.slice(
      installer.indexOf('manifest_value()'),
      installer.indexOf('PACKAGE_FILE="$TMP_DIR/$M_PACKAGE"')
    );
    assert.ok(validation.includes('manifest package name is invalid'));
    const check = spawnSync(
      'sh',
      [
        '-ec',
        `
fail() { echo "$*" >&2; exit 1; }
valid_version() { [ "$1" = "$VERSION" ]; }
${validation}
[ "$M_SHA256" = "$EXPECTED" ] && [ -f "$M_PACKAGE" ]
`,
      ],
      {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          VERSION: readFileSync('VERSION', 'utf8').trim(),
          MANIFEST_FILE: 'vasle-manifest-' + manager + '-1.2.3.txt',
          DIST_TARGET: 'example/test',
          DIST_RELEASE: '1.2.3',
          PKG_ARCH: 'example_cpu',
          PKG_MANAGER: manager,
          FREE_KB: '100',
          MEM_KB: '200',
          EXPECTED: createHash('sha256').update('fixture').digest('hex'),
        },
      }
    );
    assert.equal(check.status, 0, check.stderr);
    for (const invalid of [
      '',
      '1.2.3 ' + manager + ' 0 200',
      ('1.2.3 ' + manager + ' 100 200\n').repeat(2),
    ]) {
      writeFileSync(profiles, invalid);
      const bad = spawnSync('sh', [
        'tools/release-assets.sh',
        '1.2.3',
        pkg,
        dir,
        profiles,
      ]);
      assert.notEqual(bad.status, 0);
    }
  });
}

test('all release manifests require 33 MiB free storage and 96 MiB available RAM', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'vasle-limits-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const profiles = 'package/release-targets.txt';
  const targets = readFileSync(profiles, 'utf8')
    .split('\n')
    .filter((line) => /^\d/.test(line));
  assert.ok(targets.length > 0);
  for (const target of targets) {
    const [release, manager] = target.split(/\s+/);
    const pkg = path.join(dir, manager === 'apk' ? 'test.apk' : 'test.ipk');
    writeFileSync(pkg, 'fixture');
    const build = spawnSync(
      'sh',
      ['tools/release-assets.sh', release, pkg, dir, profiles],
      {encoding: 'utf8'}
    );
    assert.equal(build.status, 0, build.stderr);
    const manifest = readFileSync(
      path.join(dir, `vasle-manifest-${manager}-${release}.txt`),
      'utf8'
    );
    assert.match(manifest, /^min_free_kb=33792$/m);
    assert.match(manifest, /^min_mem_kb=98304$/m);
  }
});
