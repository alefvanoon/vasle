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
