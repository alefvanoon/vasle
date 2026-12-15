import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import test from 'node:test';

const repo = path.resolve(import.meta.dirname, '..');
const source = fs.readFileSync(
  path.join(repo, 'root/usr/libexec/vasle/reconcile-cron'),
  'utf8'
);
const packageRecipe = fs.readFileSync(
  path.join(repo, 'package/luci-app-vasle/Makefile'),
  'utf8'
);

function runReconcile(
  enabled: boolean,
  monitor = false,
  cronExit = 0,
  app = 'manual'
) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vasle-cron-test-'));
  const cronDir = path.join(root, 'etc/crontabs');
  const mockBin = path.join(root, 'bin');
  fs.mkdirSync(cronDir, {recursive: true});
  fs.mkdirSync(mockBin, {recursive: true});
  const cron = path.join(cronDir, 'root');
  fs.writeFileSync(
    cron,
    [
      "0 4 * * * /usr/bin/ubus call luci.vpn_manager refreshAll '{}' >/dev/null 2>&1",
      '# vpn-manager subscription refresh',
      "0 5 * * * /usr/bin/ubus call luci.vpn_manager refreshAll '{}' >/dev/null 2>&1",
      "15 */6 * * * /usr/bin/ubus call luci.vasle refreshAll '{}' >/dev/null 2>&1",
      '# vasle subscription refresh',
      "0 2 * * * /usr/bin/ubus call luci.vasle refreshAll '{}' >/dev/null 2>&1",
      "* * * * * /usr/bin/ubus -t 60 call luci.vasle healthCheck '{}' >/dev/null 2>&1 # vasle tunnel health",
      '37 4 * * * /usr/bin/vasle scheduled-update >/dev/null 2>&1 # vasle app update',
      '0 1 * * * /usr/bin/vasle scheduled-update',
      '0 1 * * * /usr/bin/example-job',
      '',
    ].join('\n')
  );
  const uci = path.join(mockBin, 'uci');
  fs.writeFileSync(
    uci,
    '#!/bin/sh\ncase "$3" in\n  vasle.main.app_updates) echo "$MOCK_APP" ;;\n  vasle.main.monitor) echo "$MOCK_MONITOR" ;;\n  vasle.main.refresh_hours) echo 3 ;;\n  vasle.main.auto_update) echo "$MOCK_AUTO_UPDATE" ;;\n  *) exit 1 ;;\nesac\n',
    {mode: 0o700}
  );
  fs.chmodSync(uci, 0o700);
  const cronInit = path.join(root, 'cron-init');
  fs.writeFileSync(cronInit, `#!/bin/sh\nexit ${cronExit}\n`, {mode: 0o700});
  let script = source
    .replaceAll('/etc/crontabs', cronDir)
    .replaceAll('/etc/init.d/cron', cronInit);
  const runnable = path.join(root, 'reconcile-cron');
  fs.writeFileSync(runnable, script, {mode: 0o700});
  fs.chmodSync(runnable, 0o700);
  const result = spawnSync('/bin/sh', [runnable], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${mockBin}:/usr/bin:/bin`,
      MOCK_APP: app,
      MOCK_MONITOR: monitor ? '1' : '0',
      MOCK_AUTO_UPDATE: enabled ? '1' : '0',
    },
  });
  const finalCron = fs.readFileSync(cron, 'utf8');
  fs.rmSync(root, {recursive: true, force: true});
  return {result, finalCron};
}

function runPackagePostrm() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vasle-postrm-test-'));
  const cronDir = path.join(root, 'etc/crontabs');
  const initDir = path.join(root, 'etc/init.d');
  const rcDir = path.join(root, 'etc/rc.d');
  const tempDir = path.join(root, 'tmp');
  fs.mkdirSync(cronDir, {recursive: true});
  fs.mkdirSync(initDir, {recursive: true});
  fs.mkdirSync(rcDir, {recursive: true});
  fs.mkdirSync(tempDir, {recursive: true});
  const cron = path.join(cronDir, 'root');
  fs.writeFileSync(
    cron,
    [
      "15 */6 * * * /usr/bin/ubus call luci.vasle refreshAll '{}' >/dev/null 2>&1 # vasle subscription refresh",
      "0 4 * * * /usr/bin/ubus call luci.vpn_manager refreshAll '{}' >/dev/null 2>&1",
      '# vpn-manager subscription refresh',
      "0 5 * * * /usr/bin/ubus call luci.vpn_manager refreshAll '{}' >/dev/null 2>&1",
      "0 2 * * * /usr/bin/ubus call luci.vasle refreshAll '{}' >/dev/null 2>&1",
      "* * * * * /usr/bin/ubus -t 60 call luci.vasle healthCheck '{}' >/dev/null 2>&1 # vasle tunnel health",
      '37 4 * * * /usr/bin/vasle scheduled-update >/dev/null 2>&1 # vasle app update',
      '0 1 * * * /usr/bin/vasle scheduled-update',
      '0 1 * * * /usr/bin/example-job',
      '',
    ].join('\n')
  );
  const cronRestart = path.join(initDir, 'cron');
  const rpcdReload = path.join(initDir, 'rpcd');
  for (const script of [cronRestart, rpcdReload]) {
    fs.writeFileSync(script, '#!/bin/sh\nexit 0\n', {mode: 0o700});
    fs.chmodSync(script, 0o700);
  }
  const postrm = packageRecipe.match(
    /define Package\/luci-app-vasle\/postrm\n([\s\S]*?)\nendef/
  );
  assert.ok(postrm, 'package postrm hook exists');
  const generated = spawnSync('make', ['-f', '-'], {
    cwd: root,
    encoding: 'utf8',
    input: `${postrm[0]}
$(file >hook,$(Package/luci-app-vasle/postrm))
all: ;
`,
  });
  assert.equal(generated.status, 0, generated.stderr);
  const script = fs
    .readFileSync(path.join(root, 'hook'), 'utf8')
    .replaceAll('/etc/crontabs', cronDir)
    .replaceAll('/etc/init.d/cron', cronRestart)
    .replaceAll('/etc/init.d/rpcd', rpcdReload)
    .replaceAll('/etc/rc.d', rcDir)
    .replaceAll('/tmp/luci-indexcache.', `${tempDir}/luci-indexcache.`)
    .replaceAll('/tmp/luci-modulecache', `${tempDir}/luci-modulecache`);
  const runner = path.join(root, 'postrm');
  fs.writeFileSync(runner, script, {mode: 0o700});
  const result = spawnSync('/bin/sh', [runner, 'remove'], {
    encoding: 'utf8',
    env: {...process.env, IPKG_INSTROOT: ''},
  });
  const finalCron = fs.readFileSync(cron, 'utf8');
  fs.rmSync(root, {recursive: true, force: true});
  return {result, finalCron};
}

test('scheduled refresh is one tagged line and replaces legacy jobs without deleting other cron entries', () => {
  const {result, finalCron} = runReconcile(true);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    (finalCron.match(/# vasle subscription refresh/g) || []).length,
    1
  );
  assert.match(
    finalCron,
    /^15 \*\/3 \* \* \* \/usr\/bin\/ubus call luci\.vasle refreshAll .*# vasle subscription refresh$/m
  );
  assert.doesNotMatch(
    finalCron,
    /0 4 \* \* \* \/usr\/bin\/ubus call luci\.vpn_manager refreshAll/
  );
  assert.match(
    finalCron,
    /0 5 \* \* \* \/usr\/bin\/ubus call luci\.vpn_manager refreshAll/
  );
  assert.doesNotMatch(
    finalCron,
    /luci\.vasle refreshAll.*\n# vasle subscription refresh/
  );
  assert.match(
    finalCron,
    /0 2 \* \* \* \/usr\/bin\/ubus call luci\.vasle refreshAll/
  );
  assert.match(finalCron, /0 1 \* \* \* \/usr\/bin\/example-job/);
});

test('disabled refresh removes Vasle and legacy commands while preserving unrelated cron entries', () => {
  const {result, finalCron} = runReconcile(false);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(
    finalCron,
    /0 4 \* \* \* \/usr\/bin\/ubus call luci\.vpn_manager refreshAll/
  );
  assert.match(
    finalCron,
    /0 5 \* \* \* \/usr\/bin\/ubus call luci\.vpn_manager refreshAll/
  );
  assert.doesNotMatch(
    finalCron,
    /15 \*\/6 \* \* \* \/usr\/bin\/ubus call luci\.vasle refreshAll/
  );
  assert.match(
    finalCron,
    /0 2 \* \* \* \/usr\/bin\/ubus call luci\.vasle refreshAll/
  );
  assert.match(finalCron, /0 1 \* \* \* \/usr\/bin\/example-job/);
});

test('package uninstall removes complete tagged and legacy scheduled refresh commands', () => {
  assert.match(packageRecipe, /# vasle subscription refresh/);
  assert.match(packageRecipe, /function is_refresh\(line, service\)/);
  assert.match(packageRecipe, /is_refresh\(\$\$0, "vasle"\)/);
  assert.match(packageRecipe, /is_refresh\(\$\$0, "vpn_manager"\)/);
  assert.match(
    packageRecipe,
    /pending_marker = "# vpn-manager subscription refresh"/
  );
});

test('package uninstall preserves untagged refresh commands and removes only generated Vasle jobs', () => {
  const {result, finalCron} = runPackagePostrm();
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(
    finalCron,
    /15 \*\/6 \* \* \* \/usr\/bin\/ubus call luci\.vasle refreshAll/
  );
  assert.doesNotMatch(
    finalCron,
    /0 4 \* \* \* \/usr\/bin\/ubus call luci\.vpn_manager refreshAll/
  );
  assert.match(
    finalCron,
    /0 5 \* \* \* \/usr\/bin\/ubus call luci\.vpn_manager refreshAll/
  );
  assert.match(
    finalCron,
    /0 2 \* \* \* \/usr\/bin\/ubus call luci\.vasle refreshAll/
  );
  assert.match(finalCron, /0 1 \* \* \* \/usr\/bin\/example-job/);
});

test('tunnel monitoring has one independent, removable cron job', () => {
  const enabled = runReconcile(false, true);
  assert.equal(enabled.result.status, 0);
  assert.equal(enabled.finalCron.split('# vasle tunnel health').length, 2);
  assert.ok(enabled.finalCron.includes('call luci.vasle healthCheck'));
  assert.ok(!runReconcile(true).finalCron.includes('healthCheck'));
  assert.ok(!runPackagePostrm().finalCron.includes('healthCheck'));
});

test('reports failure when cron cannot activate monitoring', () => {
  assert.equal(runReconcile(false, true, 1).result.status, 1);
});

test('daily app updates are opt-in and independent of subscriptions', () => {
  for (const mode of ['check', 'install']) {
    const {result, finalCron} = runReconcile(false, false, 0, mode);
    assert.equal(result.status, 0);
    assert.equal(finalCron.split('# vasle app update').length, 2);
    assert.ok(finalCron.includes('37 4 * * * /usr/bin/vasle scheduled-update'));
    assert.ok(!finalCron.includes('# vasle subscription refresh'));
  }
  for (const job of [
    runReconcile(true),
    runReconcile(true, false, 0, 'invalid'),
    runPackagePostrm(),
  ]) {
    assert.ok(!job.finalCron.includes('# vasle app update'));
    assert.ok(
      job.finalCron.includes('0 1 * * * /usr/bin/vasle scheduled-update')
    );
  }
});

test('BusyBox awk can filter existing schedules during updates and removal', (t) => {
  const busybox = process.env.BUSYBOX || 'busybox';
  const probe = spawnSync(busybox, ['awk', 'BEGIN { exit 0 }']);
  if (probe.error && !process.env.BUSYBOX) return t.skip('BusyBox unavailable');
  assert.equal(probe.status, 0);
  for (const script of [source, packageRecipe.replaceAll('$$', () => '$')]) {
    const filter = script.match(
      /awk '(\s*function is_refresh[\s\S]*?)' "\$CRON"/
    );
    assert.ok(filter);
    const result = spawnSync(busybox, ['awk', filter[1]], {
      encoding: 'utf8',
      input: [
        "* * * * * /usr/bin/ubus -t 60 call luci.vasle healthCheck '{}' # vasle tunnel health",
        '37 4 * * * /usr/bin/vasle scheduled-update # vasle app update',
        '0 1 * * * /usr/bin/example-job',
        '',
      ].join('\n'),
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, '0 1 * * * /usr/bin/example-job\n');
  }
});
