import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const repo = path.resolve(import.meta.dirname, '..');
const recipe = fs.readFileSync(
  path.join(repo, 'package/luci-app-vasle/Makefile'),
  'utf8'
);

test('standard LuCI package uses the Vasle name and installs every listed runtime component', () => {
  assert.match(recipe, /^PKG_NAME:=luci-app-vasle$/m);
  assert.match(recipe, /define Package\/luci-app-vasle\n\s*PKGARCH:=all/);
  assert.match(recipe, /\/etc\/config\/vasle/);
  assert.match(recipe, /\/etc\/vasle\/data\.json/);
  assert.match(recipe, /luci\.vasle/);
  assert.match(recipe, /luci\.vasle\.uc/);
  assert.match(recipe, /\/usr\/bin\/vasle/);
  assert.match(recipe, /\/usr\/libexec\/vasle\/migrate/);
  assert.match(recipe, /\/usr\/libexec\/vasle\/network/);
  assert.match(recipe, /\/usr\/libexec\/vasle\/xray-run/);
  assert.match(recipe, /\/etc\/init\.d\/vasle-xray/);
  assert.match(recipe, /\/usr\/share\/vasle\/VERSION/);
  assert.match(recipe, /\+kmod-nft-tproxy/);
  assert.match(recipe, /\+kmod-nft-fib/);

  for (const match of recipe.matchAll(/\$\(VASLE_SOURCE_ROOT\)\/([^\s]+)/g)) {
    const source = match[1].replace(/\)$/, '');
    assert.ok(
      fs.existsSync(path.join(repo, source)),
      `missing package source ${source}`
    );
  }
});

test('Vasle requires GeoIP even when Xray Core is already installed', () => {
  const dependencies = recipe.match(/^\s*DEPENDS:=(.+)$/m)?.[1].split(/\s+/);
  assert.ok(dependencies?.includes('+xray-core'));
  assert.ok(
    dependencies?.includes('+v2ray-geoip'),
    'geoip:private requires geoip.dat'
  );
});

test('rpcd Ucode plugin avoids unsupported non-capturing regex groups', () => {
  const plugin = fs.readFileSync(
    path.join(repo, 'root/usr/share/rpcd/ucode/luci.vasle.uc'),
    'utf8'
  );
  assert.doesNotMatch(plugin, /\(\?:/);
});

test('package hooks preserve user data, migrate without enabling traffic interception, and stop before removal', () => {
  assert.match(recipe, /if \/usr\/libexec\/vasle\/migrate; then/);
  assert.match(recipe, /MIGRATION_STATUS=\/etc\/vasle\/migration-status/);
  assert.match(
    recipe,
    /rm -f "\$\$MIGRATION_STATUS"[\s\S]*?if \/usr\/libexec\/vasle\/migrate; then/
  );
  assert.match(recipe, /printf '%s\\n' failed/);
  assert.match(recipe, /Package\/luci-app-vasle\/preinst/);
  assert.match(
    recipe,
    /case "\$\$\{1:-\}" in[\s\S]*?upgrade\) exit 0[\s\S]*?remove\|deinstall/
  );
  assert.match(recipe, /if \[ -L \/etc\/vasle \]/);
  assert.match(
    recipe,
    /\[ -f \/etc\/vasle\/data\.json \] && \[ ! -L \/etc\/vasle\/data\.json \]/
  );
  assert.doesNotMatch(recipe, /\/etc\/init\.d\/vasle(?:-xray)? enable/);
  assert.match(recipe, /\/etc\/init\.d\/vasle stop/);
  assert.match(recipe, /\/etc\/init\.d\/vasle-xray stop/);
  assert.match(
    recipe,
    /could not safely remove owned network state; package removal was stopped/
  );
  assert.match(
    recipe,
    /could not safely stop managed Xray; package removal was stopped/
  );
  assert.doesNotMatch(
    recipe,
    /\/etc\/init\.d\/vasle(?:-xray)? stop \/dev\/null 2>&1 \|\| true/
  );
  assert.doesNotMatch(recipe, /rm -rf \/etc\/vasle/);
  assert.match(recipe, /\/etc\/rc\.d\/S97vasle/);
});

test('generated package lifecycle hooks parse as POSIX shell', (context) => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'vasle-package-hooks-')
  );
  context.after(() => fs.rmSync(directory, {recursive: true, force: true}));
  for (const hook of ['preinst', 'postinst', 'prerm', 'postrm']) {
    const block = recipe.match(
      new RegExp(`define Package/luci-app-vasle/${hook}\\n([\\s\\S]*?)\\nendef`)
    );
    assert.ok(block, `package ${hook} hook exists`);
    const file = path.join(directory, hook);
    fs.writeFileSync(
      path.join(directory, 'Makefile'),
      `${block[0]}
$(file >${hook},$(Package/luci-app-vasle/${hook}))
all: ;
`
    );
    const generated = spawnSync('make', [], {
      cwd: directory,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.equal(generated.status, 0, generated.stderr);
    const result = spawnSync('sh', ['-n', file], {encoding: 'utf8'});
    assert.equal(result.status, 0, `${hook}: ${result.stderr}`);
    if (hook === 'prerm' || hook === 'postrm') {
      assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /^set -- remove$/m);
      const apk = spawnSync('make', ['CONFIG_USE_APK=y'], {
        cwd: directory,
        encoding: 'utf8',
      });
      assert.equal(apk.status, 0, apk.stderr);
      assert.match(fs.readFileSync(file, 'utf8'), /^set -- remove$/m);
    }
    if (hook === 'postinst') {
      const script = fs.readFileSync(file, 'utf8');
      const decision = script.match(
        /^if .*\n\s*\/etc\/init\.d\/vasle disable .*\n\s*\/etc\/init\.d\/vasle-xray disable .*\nfi$/m
      );
      assert.ok(decision);
      const isolated = decision[0].replaceAll('/etc/init.d/', 'record ');
      for (const enabled of ['1', '0', 'missing']) {
        const run = spawnSync(
          'sh',
          [
            '-c',
            `
          uci() {
            [ "$*" = "-q get vasle.main.enabled" ] || return 1
            [ "$enabled" != missing ] || return 1
            echo "$enabled"
          }
          record() { echo "$*" >&3; }
          exec 3>&1
          ${isolated}
        `,
          ],
          {encoding: 'utf8', env: {enabled}}
        );
        assert.equal(run.status, 0, run.stderr);
        assert.equal(
          run.stdout,
          enabled === '1' ? '' : 'vasle disable\nvasle-xray disable\n',
          enabled
        );
      }
    }
  }
});

test('SDK source archive includes every Vasle package input', () => {
  const workflow = fs.readFileSync(
    '.github/workflows/openwrt-packages.yml',
    'utf8'
  );
  const archive = workflow.match(/git archive HEAD ([^|]+) \| tar/);
  assert.ok(archive);
  const paths = archive[1].trim().split(/\s+/);
  for (const [, file] of recipe.matchAll(
    /\$\(VASLE_SOURCE_ROOT\)\/([^\s)]+)/g
  )) {
    assert.ok(
      paths.some((dir) => file === dir || file.startsWith(dir + '/')),
      file
    );
  }
});
