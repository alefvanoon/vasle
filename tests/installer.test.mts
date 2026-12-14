import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {execFileSync, spawnSync} from 'node:child_process';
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

test('installer requires exact release metadata and a pinned SHA-256 before package installation', () => {
  for (const field of [
    'openwrt_release',
    'package_manager',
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
  assert.doesNotMatch(installer, /M_TARGET|M_ARCH/);
  assert.match(installer, /M_MANAGER.*PKG_MANAGER/);
});

test('installer refreshes the selected package manager indexes before dependency installation', () => {
  assert.match(installer, /apk update \|\| fail/);
  assert.match(installer, /opkg update \|\| fail/);
  const indexRefresh = installer.indexOf('apk update || fail');
  const backup = installer.indexOf('BACKUP_DIR="/root/vasle-backups/install-');
  const packageInstall = installer.indexOf(
    'apk add --keys-dir "$APK_KEYS" "$PACKAGE_FILE"'
  );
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
  assert.match(installer, /apk verify --keys-dir/);
  for (const key of ['vasle-usign.pub', 'vasle-apk.pub']) {
    const bytes = readFileSync(path.join(root, 'package/keys', key));
    assert.ok(
      installer.includes(createHash('sha256').update(bytes).digest('hex'))
    );
  }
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

test('staged app changes enforce direction and require managed Xray', () => {
  const start = installer.indexOf('current=$(cat /usr/share/vasle/VERSION)');
  const end = installer.indexOf('\nfi', start);
  assert.ok(start > 0 && end > start);
  const guard = installer
    .slice(start, end)
    .replace('$(cat /usr/share/vasle/VERSION)', '1.9.9');
  for (const [action, version, managed, ok] of [
    ['update', '1.10.0', '1', true],
    ['rollback', '1.9.8', '1', true],
    ['update', '1.9.8', '1', false],
    ['rollback', '1.10.0', '1', false],
    ['update', '1.9.9', '1', false],
    ['update', '1.10.0-rc.1', '1', false],
    ['update', '2.0.0', '0', false],
  ] as const) {
    const r = spawnSync('sh', ['-ec', 'fail() { exit 1; }\n' + guard], {
      env: {
        ...process.env,
        STAGED: action,
        M_VERSION: version,
        XRAY_INSTALLED: managed,
      },
    });
    assert.equal(r.status, ok ? 0 : 1, action + ' ' + version);
  }
});

test('installer shell syntax is valid', () => {
  const result = spawnSync('sh', ['-n', installerPath], {encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr);
});

function readmeInstallCommands() {
  const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
  const section = readme
    .split('### Install script')[1]
    .split('### Development build')[0];
  const commands = Array.from(
    section.matchAll(/```sh\n([\s\S]*?)```/g),
    (match) => match[1]
  );
  assert.equal(commands.length, 2);
  return commands;
}

test('README checksum matches install.sh at the downloaded Git tag', () => {
  const [preview] = readmeInstallCommands();
  const url = preview.match(/wget -O "\$installer" (https:\/\/\S+) &&/);
  assert.ok(url, 'Expected a pinned installer download');
  const tag = new URL(url[1]).pathname.split('/').at(-2);
  assert.ok(tag && /^v[0-9]+\.[0-9]+\.[0-9]+$/.test(tag));
  const bytes = execFileSync(
    'git',
    ['show', 'refs/tags/' + tag + ':install.sh'],
    {
      cwd: root,
    }
  );
  const digest = createHash('sha256').update(bytes).digest('hex');
  const checksum = preview.match(
    /echo "([a-f0-9]{64})  \$installer" \| sha256sum -c - &&/
  );
  assert.equal(
    checksum?.[1],
    digest,
    'README SHA-256 for ' + tag + ':install.sh'
  );
});

test('README pins the release installer and previews before installation', () => {
  const version = readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
  const commands = readmeInstallCommands();
  const [preview, install] = commands;
  assert.ok(preview.includes('export VASLE_REPOSITORY=alefvanoon/vasle'));
  assert.ok(
    preview.includes(
      'https://raw.githubusercontent.com/alefvanoon/vasle/v' +
        version +
        '/install.sh'
    )
  );
  const command = 'sh "$installer" --version ' + version;
  assert.ok(preview.trim().endsWith(command + ' --dry-run'));
  assert.equal(install.trim(), command);
  for (const script of commands) {
    const check = spawnSync('sh', ['-n'], {input: script, encoding: 'utf8'});
    assert.equal(check.status, 0, check.stderr);
  }
});
