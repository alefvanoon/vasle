import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';

const installer = readFileSync('install.sh', 'utf8');
const digest = createHash('sha256').update('fixture').digest('hex');

for (const manager of ['apk', 'opkg']) {
  for (const [scenario, error] of [
    ['fresh', ''],
    ['existing', ''],
    ['running', 'Disconnect it in LuCI'],
    ['signature', 'signature verification failed'],
    ['offline', 'cannot read vasle-manifest'],
    ['incompatible', 'manifest is for OpenWrt'],
    ['storage', 'insufficient writable storage'],
    ['memory', 'insufficient available memory'],
    ['corrupt', 'checksum mismatch'],
    ['dependencies', 'cannot resolve installation'],
    ['failed', 'package manager installation failed'],
    ['wrong-version', 'installed version mismatch'],
  ]) {
    test(manager + ' unattended install: ' + scenario, (t) => {
      const dir = mkdtempSync(path.join(tmpdir(), 'vasle-install-test-'));
      t.after(() => rmSync(dir, {recursive: true, force: true}));
      for (const name of [
        'etc/apk/keys',
        'etc/config',
        'etc/init.d',
        'usr/share/vasle',
        'usr/bin',
        'tmp',
        'proc',
        'assets',
      ]) {
        mkdirSync(path.join(dir, name), {recursive: true});
      }
      function file(name: string, data: string | Buffer) {
        writeFileSync(path.join(dir, name), data, {mode: 0o700});
      }
      file(
        'etc/openwrt_release',
        "DISTRIB_RELEASE='1.2.3'\nDISTRIB_TARGET='example/test'\n"
      );
      if (scenario === 'running')
        file('etc/init.d/vasle-xray', '#!/bin/sh\nexit 0\n');
      file(
        'proc/meminfo',
        'MemFree: 500 kB\nMemAvailable: ' +
          (scenario === 'memory' ? 0 : 100) +
          ' kB\n'
      );
      file('etc/apk/keys/feed.pem', 'feed');
      if (scenario === 'existing' || scenario === 'failed')
        file('etc/config/vasle', 'saved');
      const pkg =
        'luci-app-vasle_1.0.0-openwrt-1.2.3_all.' +
        (manager === 'apk' ? 'apk' : 'ipk');
      file('assets/' + pkg, scenario === 'corrupt' ? 'damaged' : 'fixture');
      const manifest = 'assets/vasle-manifest-' + manager + '-1.2.3.txt';
      file(
        manifest,
        [
          'version=1.0.0',
          'openwrt_release=' +
            (scenario === 'incompatible' ? '2.0.0' : '1.2.3'),
          'package_manager=' + manager,
          'package=' + pkg,
          'sha256=' + digest,
          'min_free_kb=' + (scenario === 'storage' ? 101 : 100),
          'min_mem_kb=100',
        ].join('\n') + '\n'
      );
      file(manifest + '.sig', 'signature');
      file('assets/vasle-apk.pem', readFileSync('package/keys/vasle-apk.pub'));
      file(
        'assets/vasle-usign.pub',
        readFileSync('package/keys/vasle-usign.pub')
      );

      // Redirect router paths, and stub downloads, signatures and package operations.
      const script = installer
        .replace(/\/(etc|usr|tmp|root|proc|overlay)\b/g, dir + '/$1')
        .replaceAll(
          'if command -v apk >/dev/null 2>&1; then',
          'if [ "$manager" = apk ]; then'
        );
      const stubs = `
id() { echo 0; }
df() { printf 'header\\nfixture 200 100 100\\n'; }
usign() { [ "$scenario" != signature ]; }
uclient_fetch() {
  [ "$scenario" != offline ] || return 1
  cp "assets/\${6##*/}" "$5"
}
apk() { package_command "$@"; }
opkg() { package_command "$@"; }
package_command() {
  case "$1" in
    --print-arch) echo example ;;
    print-architecture) echo 'arch example 10' ;;
    info|status)
      [ "$scenario" = existing ] || return 1
      case "$*" in *luci-app-vasle) ;; *) return 1 ;; esac
      echo 'Status: install ok installed' ;;
    verify) [ "$scenario" != signature ] ;;
    update) return 0 ;;
    adbdump) printf '  name: luci-app-vasle\\n  version: 1.0.0-r1\\n  arch: noarch\\n' ;;
    --simulate|--noaction) [ "$scenario" != dependencies ] ;;
    add|install)
      echo install >> calls
      if [ "$scenario" = failed ]; then echo changed > etc/config/vasle; return 1; fi
      if [ "$scenario" != wrong-version ]; then echo 1.0.0 > usr/share/vasle/VERSION; fi
      cp -p install.sh usr/bin/vasle ;;
    *) return 1 ;;
  esac
}
`;
      file(
        'install.sh',
        stubs + script.replaceAll('uclient-fetch', 'uclient_fetch')
      );
      const result = spawnSync('sh', ['install.sh'], {
        cwd: dir,
        env: {PATH: '/usr/bin:/bin', scenario, manager},
        stdio: ['ignore', 'pipe', 'pipe'],
        encoding: 'utf8',
        timeout: 5000,
      });
      if (scenario === 'existing')
        assert.match(result.stdout, /Existing Vasle package detected/);
      assert.equal(result.status, error ? 1 : 0, result.stdout + result.stderr);
      assert.ok(result.stderr.includes(error), result.stderr);
      assert.equal(result.stdout.includes('successfully'), !error);
      assert.equal(
        readdirSync(dir).includes('calls'),
        !error || scenario === 'failed' || scenario === 'wrong-version'
      );
      assert.deepEqual(readdirSync(path.join(dir, 'tmp')), []);
      if (scenario === 'existing' || scenario === 'failed')
        assert.equal(
          readFileSync(path.join(dir, 'etc/config/vasle'), 'utf8'),
          'saved'
        );
    });
  }
}
