import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const installerPath = path.join(root, 'install.sh');
const packagePath = path.join(root, 'package/luci-app-vasle/Makefile');
const installer = await readFile(installerPath, 'utf8');
const packageRecipe = await readFile(packagePath, 'utf8');

function runInstaller(args: string[] = [], env: NodeJS.ProcessEnv = {}) {
  return spawnSync('sh', [installerPath, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: {...process.env, ...env},
  });
}

test('installer help is available without root or router access', () => {
  const result = runInstaller(['--help']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /--version VERSION/);
  assert.match(result.stdout, /--dry-run/);
});

test('installer rejects malformed pinned versions before environment changes', () => {
  const result = runInstaller(['--version', '../bad']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /invalid version/);
});

test('installer rejects non-HTTPS release sources', () => {
  const result = runInstaller(['--dry-run'], {
    VASLE_RELEASE_BASE_URL: 'http://example.invalid/releases',
  });
  assert.notEqual(result.status, 0);
  if (process.getuid?.() === 0) {
    assert.match(result.stderr, /must use HTTPS/);
  } else {
    assert.match(result.stderr, /run this installer as root/);
  }
  assert.match(installer, /release base URL must use HTTPS/);
});

test('installer refuses unsupported host operating systems before downloads or writes', () => {
  const result = runInstaller(['--dry-run'], {PATH: '/usr/bin:/bin'});
  assert.notEqual(result.status, 0);
  if (process.getuid?.() === 0) {
    assert.match(result.stderr, /OpenWrt/);
  } else {
    assert.match(result.stderr, /run this installer as root/);
  }
  assert.doesNotMatch(
    installer,
    /--no-check-certificate|--insecure|--allow-untrusted/
  );
});

test('installer requires exact target metadata and a pinned SHA-256 before package installation', () => {
  for (const field of [
    'openwrt_release',
    'target',
    'package_manager',
    'architecture',
    'package',
    'sha256',
    'min_free_kb',
    'min_mem_kb',
  ]) {
    assert.ok(
      installer.includes(`manifest_value ${field}`),
      `missing manifest field ${field}`
    );
  }
  assert.match(installer, /sha256sum/);
  assert.match(installer, /M_RELEASE.*DIST_RELEASE/);
  assert.match(installer, /M_TARGET.*DIST_TARGET/);
  assert.match(installer, /M_MANAGER.*PKG_MANAGER/);
  assert.match(installer, /M_ARCH.*PKG_ARCH/);
});

test('installer refreshes the selected package manager indexes before dependency installation', () => {
  assert.match(installer, /apk update \|\| fail/);
  assert.match(installer, /opkg update \|\| fail/);
  const indexRefresh = installer.indexOf('apk update || fail');
  const backup = installer.indexOf('BACKUP_DIR="/root/vasle-backups/install-');
  const packageInstall = installer.indexOf('apk add "$PACKAGE_FILE"');
  assert.ok(
    indexRefresh >= 0 && backup > indexRefresh && packageInstall > backup
  );
});

test('installer HTTPS fetches have finite connection and request timeouts', () => {
  assert.match(installer, /uclient-fetch -q -T 30/);
  assert.match(installer, /--connect-timeout 20 --max-time 180/);
  assert.doesNotMatch(installer, /--no-check-certificate|--insecure/);
});

test('installer does not invent a repository owner and blocks unverifiable opkg artifacts', () => {
  assert.match(installer, /release source is not configured/);
  assert.doesNotMatch(installer, /alefvanoon\/vasle/);
  assert.match(installer, /usign -V -m/);
  assert.match(
    installer,
    /opkg releases require a pre-provisioned Vasle usign public key/
  );
  assert.doesNotMatch(
    installer,
    /--allow-untrusted|--force-checksum|--no-check-certificate|--insecure/
  );
});

test('installer warns about an existing Xray service without stopping it', () => {
  assert.match(
    installer,
    /if \[ -x \/etc\/init\.d\/xray \]; then[\s\S]*will not stop or modify it/
  );
  assert.doesNotMatch(installer, /\/etc\/init\.d\/xray (?:stop|disable)/);
});

test('legacy migration status is persisted and checked before installer reports completion', () => {
  assert.match(
    packageRecipe,
    /MIGRATION_STATUS=\/etc\/vasle\/migration-status/
  );
  assert.match(packageRecipe, /printf '%s\\n' complete/);
  assert.match(packageRecipe, /printf '%s\\n' failed/);
  assert.match(installer, /cat \/etc\/vasle\/migration-status/);
  assert.match(
    installer,
    /Package installation completed, but legacy VPN Manager migration is incomplete/
  );
});

test('installer trap restores backed-up settings on interruption during package installation', () => {
  assert.match(installer, /on_signal\(\)[\s\S]*restore_existing_settings/);
  assert.match(installer, /INSTALL_TRANSACTION=1[\s\S]*apk add/);
  assert.match(installer, /INSTALL_TRANSACTION=1[\s\S]*opkg install/);
  assert.match(installer, /package-manager state may be partial/);
  assert.match(installer, /backup retained at/);
});

test('installer rejects symlinked settings and backup paths before copying', () => {
  assert.match(installer, /\[ -L "\$source_path" \]/);
  assert.match(installer, /\[ -L \/root\/vasle-backups \]/);
  assert.match(installer, /refusing to restore through a symbolic link/);
});

test('OpenWrt package recipe reads the shared VERSION and excludes runtime backups and build artifacts', () => {
  assert.match(packageRecipe, /cat \$\(VASLE_SOURCE_ROOT\)\/VERSION/);
  assert.match(packageRecipe, /PKG_NAME:=luci-app-vasle/);
  assert.match(packageRecipe, /PKGARCH:=all/);
  assert.doesNotMatch(packageRecipe, /backups\/|dist\//);
  assert.doesNotMatch(packageRecipe, /root\/etc\/vpn-manager\/data\.json/);
  const defaultData = JSON.parse(
    readFileSync(path.join(root, 'root/etc/vasle/data.json'), 'utf8')
  );
  assert.deepEqual(defaultData, {
    subscriptions: [],
    servers: [],
    selected_server: null,
    xray_options: null,
  });
  assert.match(packageRecipe, /Package\/luci-app-vasle\/postinst/);
  assert.match(packageRecipe, /Package\/luci-app-vasle\/postrm/);
});

test('installer shell syntax is valid', () => {
  const result = spawnSync('sh', ['-n', installerPath], {encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr);
});
