import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  writeFile,
  chmod,
  readFile,
  stat,
  rm,
  access,
  symlink,
} from 'node:fs/promises';
import {spawn, spawnSync, type ChildProcess} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runnerSource = await readFile(
  path.join(repo, 'root/usr/libexec/vasle/xray-run'),
  'utf8'
);
const initSource = await readFile(
  path.join(repo, 'root/etc/init.d/vasle-xray'),
  'utf8'
);
const fixtures = new Set<string>();

const mockCommands = {
  uci: `#!/bin/sh
if [ "$1" = -q ] && [ "$2" = get ] && [ "$3" = vasle.main.enabled ]; then
	printf '%s\\n' "\${MOCK_VASLE_ENABLED:-1}"
	exit 0
fi
exit 2
`,
  jsonfilter: `#!/bin/sh
expr=
while [ "$#" -gt 0 ]; do
	if [ "$1" = -e ]; then expr=$2; break; fi
	shift
done
case "$expr" in
	'@.selected_server') printf '%s\\n' "\${MOCK_SELECTED_ID:-server-1}" ;;
	'@.servers[*].id') printf '%s\\n' "\${MOCK_SERVER_IDS:-server-1}" | tr ',' '\\n' ;;
	*) exit 1 ;;
esac
`,
  stat: `#!/bin/sh
[ "$1" = -c ] && [ "$2" = %u ] || exit 1
printf '%s\\n' "\${MOCK_OWNER_UID:-0}"
`,
  chown: `#!/bin/sh
exit 0
`,
  logger: `#!/bin/sh
printf '%s\\n' "$*" >> "$XRAY_LOG_FILE"
exit 0
`,
};

function rewriteRunner(root: string) {
  const paths = [
    ['/etc/config/vasle', path.join(root, 'etc/config/vasle')],
    ['/etc/vasle', path.join(root, 'etc/vasle')],
    ['/var/run/vasle', path.join(root, 'var/run/vasle')],
    [
      '/usr/libexec/vasle/network',
      path.join(root, 'usr/libexec/vasle/network'),
    ],
    ['/usr/bin/xray', path.join(root, 'usr/bin/xray')],
    ['/usr/libexec/vasle/xray', path.join(root, 'usr/libexec/vasle/xray')],
  ];
  const rewritten = paths.reduce(
    (text, [from, to]) => text.replaceAll(from, to),
    runnerSource
  );
  return rewritten.replace(
    'PATH=/usr/sbin:/usr/bin:/sbin:/bin',
    `PATH=${path.join(root, 'mock-bin')}:/usr/bin:/bin`
  );
}

function mockXrayScript() {
  return `#!/bin/sh
printf '%s\\n' "$0 $*" >> "$XRAY_CALL_LOG"
if [ "$1" = run ] && [ "$2" = -test ]; then
	exit "\${MOCK_XRAY_VALIDATE_EXIT:-0}"
fi
if [ "\${MOCK_XRAY_EXIT_EARLY:-0}" = 1 ]; then exit 7; fi
if [ "\${MOCK_XRAY_EXIT_AFTER:-0}" != 0 ]; then sleep "$MOCK_XRAY_EXIT_AFTER"; exit 23; fi
trap 'kill "$worker" 2>/dev/null || true; wait "$worker" 2>/dev/null || true; exit 0' TERM INT HUP
sleep 30 &
worker=$!
wait "$worker"
`;
}

interface FixtureOptions {
  selected?: string;
  primary?: boolean;
  fallback?: boolean;
  enabled?: boolean | number;
  serverIds?: string;
  validateExit?: number;
  exitEarly?: boolean;
  exitAfter?: number;
  ownerUid?: number;
}

async function fixture(options: FixtureOptions = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'vasle-xray-test-'));
  fixtures.add(root);
  const paths = {
    bin: path.join(root, 'mock-bin'),
    config: path.join(root, 'etc/config/vasle'),
    dataDir: path.join(root, 'etc/vasle'),
    data: path.join(root, 'etc/vasle/data.json'),
    xrayConfig: path.join(root, 'etc/vasle/xray.json'),
    runDir: path.join(root, 'var/run/vasle'),
    primary: path.join(root, 'usr/bin/xray'),
    fallback: path.join(root, 'usr/libexec/vasle/xray'),
    network: path.join(root, 'usr/libexec/vasle/network'),
    networkCalls: path.join(root, 'network-calls.log'),
    runner: path.join(root, 'xray-run'),
    callLog: path.join(root, 'xray-calls.log'),
  };
  for (const dir of [
    paths.bin,
    path.dirname(paths.config),
    paths.dataDir,
    paths.runDir,
    path.dirname(paths.primary),
    path.dirname(paths.fallback),
  ]) {
    await mkdir(dir, {recursive: true, mode: 0o700});
  }
  await writeFile(paths.config, "config vasle 'main'\n\toption enabled '1'\n", {
    mode: 0o600,
  });
  await writeFile(
    paths.data,
    JSON.stringify({
      selected_server: options.selected ?? 'server-1',
      servers: [{id: 'server-1'}, {id: 'server-2'}],
    }),
    {mode: 0o600}
  );
  await writeFile(paths.xrayConfig, '{"log":{"loglevel":"warning"}}\n', {
    mode: 0o600,
  });
  for (const [name, content] of Object.entries(mockCommands)) {
    const file = path.join(paths.bin, name);
    await writeFile(file, content, {mode: 0o700});
    await chmod(file, 0o700);
  }
  await writeFile(
    paths.network,
    `#!/bin/sh\nprintf '%s\\n' "$*" >> "$MOCK_NETWORK_CALLS"\nif [ "$1" = start ] && [ ! -f "$MOCK_READY_FILE" ]; then printf '%s\\n' before-ready >> "$MOCK_NETWORK_CALLS"; exit 93; fi\n[ ! -f "$MOCK_NETWORK_FAIL_FILE" ] || exit 1\nexit "\${MOCK_NETWORK_EXIT:-0}"\n`,
    {mode: 0o700}
  );
  await chmod(paths.network, 0o700);
  const xray = mockXrayScript();
  if (options.primary !== false) {
    await writeFile(paths.primary, xray, {mode: 0o555});
    await chmod(paths.primary, 0o555);
  }
  if (options.fallback) {
    await writeFile(paths.fallback, xray, {mode: 0o555});
    await chmod(paths.fallback, 0o555);
  }
  await writeFile(paths.runner, rewriteRunner(root), {mode: 0o700});
  await chmod(paths.runner, 0o700);
  const env = {
    ...process.env,
    PATH: `${paths.bin}:/usr/bin:/bin`,
    MOCK_VASLE_ENABLED:
      options.enabled === undefined ? '1' : String(options.enabled),
    MOCK_SELECTED_ID: options.selected ?? 'server-1',
    MOCK_SERVER_IDS: options.serverIds ?? 'server-1,server-2',
    MOCK_XRAY_VALIDATE_EXIT: String(options.validateExit ?? 0),
    MOCK_XRAY_EXIT_EARLY: options.exitEarly ? '1' : '0',
    MOCK_XRAY_EXIT_AFTER: String(options.exitAfter ?? 0),
    MOCK_OWNER_UID: String(options.ownerUid ?? 0),
    XRAY_CALL_LOG: paths.callLog,
    MOCK_NETWORK_CALLS: paths.networkCalls,
    MOCK_NETWORK_FAIL_FILE: path.join(root, 'network-fail'),
    MOCK_READY_FILE: path.join(paths.runDir, 'xray.ready'),
    XRAY_LOG_FILE: path.join(root, 'xray-runner.log'),
  };
  return {root, paths, env};
}

async function waitForExit(child: ChildProcess, message: string) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const signal = AbortSignal.timeout(7000);
  try {
    await once(child, 'exit', {signal});
  } catch (error) {
    if (signal.aborted) throw new Error(message);
    throw error;
  }
}

async function waitFor(
  predicate: () => boolean | Promise<boolean>,
  timeoutMs = 4000
) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  return false;
}

async function runCheck(
  fx: Awaited<ReturnType<typeof fixture>>,
  options: {env?: NodeJS.ProcessEnv} = {}
) {
  return spawnSync('sh', [fx.paths.runner, '--check'], {
    cwd: fx.root,
    env: {...fx.env, ...options.env},
    encoding: 'utf8',
    timeout: 5000,
  });
}

test.afterEach(async () => {
  for (const dir of fixtures) {
    await rm(dir, {recursive: true, force: true});
  }
  fixtures.clear();
});

test('procd init script gates startup and configures supervised respawn', () => {
  assert.match(initSource, /\/lib\/functions\/procd\.sh/);
  assert.match(initSource, /stop\(\)[\s\S]*if ! stop_service[\s\S]*procd_kill/);
  assert.match(
    initSource,
    /restart\(\)[\s\S]*if ! preserve_enabled=1 stop[\s\S]*start/
  );
  assert.match(initSource, /vasle\.main\.enabled/);
  assert.match(initSource, /XRAY_RUNNER" --check/);
  assert.match(initSource, /procd_set_param respawn 3600 5 5/);
  assert.match(
    initSource,
    /stop_service\(\)[\s\S]*uci -q set vasle\.main\.enabled=0[\s\S]*if ! \/usr\/libexec\/vasle\/network stop/
  );
  assert.match(
    initSource,
    /stop\(\)[\s\S]*if service_running[\s\S]*procd_kill[\s\S]*else[\s\S]*rm -f "\$READY_FILE"/
  );
  assert.doesNotMatch(initSource, /transparent_proxy|nft|ip rule|ip route/);
});

test('shutdown sends one TERM after cleanup even if the child is slow to exit', () => {
  const functions = runnerSource.slice(
    runnerSource.indexOf('stop_child()'),
    runnerSource.indexOf('find_xray()')
  );
  const result = spawnSync(
    'sh',
    [
      '-c',
      `
    set -eu
    ${functions}
    XRAY_PID=123
    stop_network() { echo cleanup; }
    clear_ready() { echo clear; }
    process_matches() { return 0; }
    kill() { echo "$*"; }
    sleep() { :; }
    wait() { echo "wait $1"; }
    log() { :; }
    on_signal TERM
  `,
    ],
    {encoding: 'utf8'}
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n'), [
    'cleanup',
    'clear',
    '-TERM 123',
    '-KILL 123',
    'wait 123',
  ]);
});

test('runner checks process identity before signalling the saved PID', () => {
  const start = runnerSource.indexOf('stop_child()');
  const end = runnerSource.indexOf('\nfind_xray()', start);
  const stop = runnerSource.slice(start, end);
  assert.match(stop, /if process_matches; then[\s\S]*kill -TERM/);
  assert.match(stop, /while process_matches[\s\S]*kill -KILL/);
  const signal = runnerSource.slice(runnerSource.indexOf('on_signal()'), end);
  assert.match(
    signal,
    /\[ -n "\$XRAY_PID" \] && process_matches[\s\S]*kill -"\$signal"/
  );
});

test('init stop refuses to remove the procd service when owned network cleanup fails', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'vasle-init-stop-'));
  fixtures.add(root);
  const init = path.join(root, 'vasle-xray');
  const procd = path.join(root, 'procd.sh');
  const bin = path.join(root, 'bin');
  const network = path.join(root, 'network');
  const runner = path.join(root, 'runner');
  const marker = path.join(root, 'xray.ready');
  const log = path.join(root, 'calls.log');
  await mkdir(bin, {recursive: true});
  await writeFile(marker, 'ready\n', {mode: 0o600});
  await writeFile(network, '#!/bin/sh\nexit "$MOCK_NETWORK_EXIT"\n', {
    mode: 0o700,
  });
  await chmod(network, 0o700);
  await writeFile(runner, '#!/bin/sh\n[ "$1" = --check ]\n', {mode: 0o700});
  await chmod(runner, 0o700);
  await writeFile(
    procd,
    `
procd_lock() { :; }
sleep() {
  printf 'wait\\n' >>"$MOCK_INIT_LOG"
  if [ "$MOCK_STUCK" != 1 ]; then rm -f "$READY_FILE"; fi
}
logger() { :; }
procd_kill() { printf 'kill\\n' >>"$MOCK_INIT_LOG"; [ "\${MOCK_PROCD_KILL_EXIT:-0}" = 0 ]; }
service_running() { return 0; }
_procd_status() { :; }
procd_open_service() { printf 'open:%s\\n' "$*" >>"$MOCK_INIT_LOG"; }
procd_close_service() { service_triggers; printf 'close:%s\\n' "$*" >>"$MOCK_INIT_LOG"; }
procd_open_instance() { printf 'instance\\n' >>"$MOCK_INIT_LOG"; }
procd_close_instance() { printf 'instance-close\\n' >>"$MOCK_INIT_LOG"; }
procd_set_param() { printf 'param:%s\\n' "$*" >>"$MOCK_INIT_LOG"; }
`,
    {mode: 0o600}
  );
  let initText = initSource
    .replace('/lib/functions/procd.sh', procd)
    .replaceAll('/sbin/uci', path.join(bin, 'uci'))
    .replaceAll('/usr/libexec/vasle/network', network)
    .replaceAll('/usr/libexec/vasle/xray-run', runner)
    .replaceAll('/var/run/vasle/xray.ready', marker);
  await writeFile(init, initText, {mode: 0o700});
  await writeFile(
    path.join(bin, 'uci'),
    `#!/bin/sh
case "$*" in
  '-q get vasle.main.enabled') printf '1\\n' ;;
  '-q set vasle.main.enabled=0') printf 'disabled\\n' >>"$MOCK_INIT_LOG" ;;
  'commit vasle') printf 'commit\\n' >>"$MOCK_INIT_LOG" ;;
  *) exit 1 ;;
esac
`,
    {mode: 0o700}
  );
  await chmod(path.join(bin, 'uci'), 0o700);
  const rc = path.join(root, 'rc-common-test');
  await writeFile(
    rc,
    `#!/bin/sh
initscript=$1
action=$2
shift 2
IPKG_INSTROOT=
basescript=$initscript
. "$initscript"
"$action" "$@"
`,
    {mode: 0o700}
  );
  await chmod(rc, 0o700);
  const env = {
    ...process.env,
    MOCK_INIT_LOG: log,
    MOCK_NETWORK_EXIT: '1',
    PATH: `${bin}:/usr/bin:/bin`,
  };
  const result = spawnSync('sh', [rc, init, 'stop'], {env, encoding: 'utf8'});
  assert.notEqual(result.status, 0);
  assert.equal(await readFile(log, 'utf8'), 'disabled\ncommit\n');
  assert.equal(await readFile(marker, 'utf8'), 'ready\n');

  const killResult = spawnSync('sh', [rc, init, 'stop'], {
    env: {...env, MOCK_NETWORK_EXIT: '0', MOCK_PROCD_KILL_EXIT: '1'},
    encoding: 'utf8',
  });
  assert.notEqual(
    killResult.status,
    0,
    'a failed procd deletion must be reported'
  );
  assert.equal(
    await readFile(log, 'utf8'),
    'disabled\ncommit\ndisabled\ncommit\nkill\n'
  );
  assert.equal(
    await readFile(marker, 'utf8'),
    'ready\n',
    'readiness stays until the runner exits'
  );

  const stuck = spawnSync('sh', [rc, init, 'restart'], {
    env: {...env, MOCK_NETWORK_EXIT: '0', MOCK_STUCK: '1'},
    encoding: 'utf8',
    timeout: 5000,
  });
  assert.equal(stuck.status, 1, 'stale readiness must prevent a restart');
  assert.equal(await readFile(marker, 'utf8'), 'ready\n');
  assert.doesNotMatch(await readFile(log, 'utf8'), /instance\n/);

  for (const action of ['shutdown', 'restart']) {
    await writeFile(marker, 'ready\n');
    const file = path.join(root, action + '.log');
    const result = spawnSync('sh', [rc, init, action], {
      env: {...env, MOCK_NETWORK_EXIT: '0', MOCK_INIT_LOG: file},
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const calls = await readFile(file, 'utf8');
    assert.match(calls, /^kill\nwait\n/);
    assert.doesNotMatch(calls, /disabled|commit/);
    assert.equal(calls.includes('instance\n'), action === 'restart');
  }

  const startResult = spawnSync('sh', [rc, init, 'start'], {
    env: {
      ...env,
      MOCK_INIT_LOG: path.join(root, 'start.log'),
      MOCK_NETWORK_EXIT: '0',
    },
    encoding: 'utf8',
  });
  assert.equal(startResult.status, 0, startResult.stderr);
  const startLog = await readFile(path.join(root, 'start.log'), 'utf8');
  assert.match(startLog, /open:vasle-xray/);
  assert.match(startLog, /instance\n/);
  assert.match(startLog, /param:command /);
  assert.match(startLog, /close:set/);
});

test('runner validates the selected profile, Xray config, and uses the first fixed binary without changing its mode', async () => {
  const fx = await fixture({fallback: true});
  const result = await runCheck(fx);
  assert.equal(
    result.status,
    0,
    `${result.stderr}\n${await readFile(fx.env.XRAY_LOG_FILE, 'utf8').catch(() => '')}`
  );
  const calls = await readFile(fx.paths.callLog, 'utf8');
  assert.match(
    calls,
    new RegExp(
      `${fx.paths.primary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} run -test -c`
    )
  );
  assert.equal((await stat(fx.paths.primary)).mode & 0o777, 0o555);
  assert.equal((await stat(fx.paths.fallback)).mode & 0o777, 0o555);
});

test('runner uses only the fixed fallback when the packaged Xray candidate is absent', async () => {
  const fx = await fixture({primary: false, fallback: true});
  const result = await runCheck(fx);
  assert.equal(
    result.status,
    0,
    `${result.stderr}\n${await readFile(fx.env.XRAY_LOG_FILE, 'utf8').catch(() => '')}`
  );
  const calls = await readFile(fx.paths.callLog, 'utf8');
  assert.match(
    calls,
    new RegExp(
      `${fx.paths.fallback.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} run -test -c`
    )
  );
});

test('disabled Vasle, missing selection, absent selection, and invalid Xray config all fail closed', async (_t) => {
  const disabled = await fixture({enabled: 0});
  const disabledResult = await runCheck(disabled);
  assert.notEqual(disabledResult.status, 0);
  await assert.rejects(access(disabled.paths.networkCalls));
  await assert.rejects(access(disabled.paths.callLog));

  const noSelected = await fixture({selected: 'null'});
  const noSelectedResult = await runCheck(noSelected);
  assert.notEqual(noSelectedResult.status, 0);
  await assert.rejects(access(noSelected.paths.callLog));

  const absent = await fixture({
    selected: 'unknown-server',
    serverIds: 'server-1,server-2',
  });
  const absentResult = await runCheck(absent);
  assert.notEqual(absentResult.status, 0);
  await assert.rejects(access(absent.paths.callLog));

  const invalidConfig = await fixture({validateExit: 1});
  const invalidResult = await runCheck(invalidConfig);
  assert.notEqual(invalidResult.status, 0);
  assert.match(
    runnerSource,
    /Xray configuration validation failed; details suppressed/
  );
  await assert.rejects(
    access(path.join(invalidConfig.paths.runDir, 'xray.ready'))
  );
});

test('runner rejects non-root-owned configuration and symlinked Xray config files', async () => {
  const wrongOwner = await fixture({ownerUid: 1001});
  const ownerResult = await runCheck(wrongOwner);
  assert.notEqual(ownerResult.status, 0);
  assert.match(
    await readFile(wrongOwner.env.XRAY_LOG_FILE, 'utf8'),
    /must be owned by root/
  );
  await assert.rejects(access(wrongOwner.paths.callLog));

  const linkedConfig = await fixture();
  await rm(linkedConfig.paths.xrayConfig);
  await symlink(
    path.join(linkedConfig.root, 'outside-xray.json'),
    linkedConfig.paths.xrayConfig
  );
  const symlinkResult = await runCheck(linkedConfig);
  assert.notEqual(symlinkResult.status, 0);
  assert.match(
    await readFile(linkedConfig.env.XRAY_LOG_FILE, 'utf8'),
    /managed Xray configuration is missing or unsafe/
  );
  await assert.rejects(access(linkedConfig.paths.callLog));
});

test('ready marker is published only for the live verified Xray process and is removed on stop', async () => {
  const fx = await fixture();
  const child = spawn('sh', [fx.paths.runner], {
    cwd: fx.root,
    env: fx.env,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });
  const marker = path.join(fx.paths.runDir, 'xray.ready');
  assert.equal(
    await waitFor(async () => {
      try {
        await access(marker);
        return true;
      } catch {
        return false;
      }
    }),
    true,
    stderr
  );

  const text = await readFile(marker, 'utf8');
  const fields = Object.fromEntries(
    text
      .trim()
      .split('\n')
      .map((line) => line.split('='))
  );
  const expectedHash = createHash('sha256')
    .update(await readFile(fx.paths.xrayConfig))
    .digest('hex');
  assert.deepEqual(fields, {
    selected_server: 'server-1',
    config_sha256: expectedHash,
    pid: fields.pid,
  });
  assert.match(fields.pid, /^[0-9]+$/);
  assert.equal((await stat(marker)).mode & 0o777, 0o600);
  assert.equal((await stat(fx.paths.runDir)).mode & 0o777, 0o700);
  assert.equal((await stat(fx.paths.primary)).mode & 0o777, 0o555);
  assert.equal(
    await waitFor(async () => {
      try {
        return /start/.test(await readFile(fx.paths.networkCalls, 'utf8'));
      } catch {
        return false;
      }
    }),
    true,
    'runner should activate transparent routing after Xray readiness'
  );
  assert.doesNotMatch(
    await readFile(fx.paths.networkCalls, 'utf8'),
    /before-ready/
  );
  const cmdline = (await readFile(`/proc/${fields.pid}/cmdline`))
    .toString()
    .split('\0');
  assert.ok(cmdline.includes(fx.paths.primary));
  assert.ok(cmdline.includes(fx.paths.xrayConfig));

  assert.ok(child.kill('SIGTERM'));
  await waitForExit(child, `runner did not stop; stderr=${stderr}`);
  assert.equal(child.exitCode, 0);
  assert.equal(
    await waitFor(async () => {
      try {
        await access(marker);
        return false;
      } catch {
        return true;
      }
    }),
    true
  );
  assert.match(await readFile(fx.paths.networkCalls, 'utf8'), /stop/);
});

test('Xray exit before readiness never publishes the marker', async () => {
  const fx = await fixture({exitEarly: true});
  const result = spawnSync('sh', [fx.paths.runner], {
    cwd: fx.root,
    env: fx.env,
    encoding: 'utf8',
    timeout: 5000,
  });
  assert.notEqual(result.status, 0);
  assert.match(
    await readFile(fx.env.XRAY_LOG_FILE, 'utf8'),
    /exited before readiness/
  );
  await assert.rejects(access(path.join(fx.paths.runDir, 'xray.ready')));
});

test('unexpected Xray exit removes the ready marker', async () => {
  const fx = await fixture({exitAfter: 1});
  const child = spawn('sh', [fx.paths.runner], {
    cwd: fx.root,
    env: fx.env,
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const marker = path.join(fx.paths.runDir, 'xray.ready');
  assert.equal(
    await waitFor(async () => {
      try {
        await access(marker);
        return true;
      } catch {
        return false;
      }
    }),
    true
  );
  await waitForExit(child, 'runner did not exit after Xray crash');
  assert.equal(
    await waitFor(async () => {
      try {
        await access(marker);
        return false;
      } catch {
        return true;
      }
    }),
    true
  );
  assert.match(await readFile(fx.paths.networkCalls, 'utf8'), /stop/);
});

test('failed Xray config preflight leaves network and readiness state untouched', async () => {
  const fx = await fixture({validateExit: 1});
  await writeFile(path.join(fx.paths.runDir, 'xray.ready'), 'sentinel\n', {
    mode: 0o600,
  });
  const result = await runCheck(fx);
  assert.notEqual(result.status, 0);
  assert.equal(
    await readFile(path.join(fx.paths.runDir, 'xray.ready'), 'utf8'),
    'sentinel\n'
  );
  await assert.rejects(access(fx.paths.networkCalls));
});

test('runner retains readiness state when Xray exits and owned-network cleanup fails', async () => {
  const fx = await fixture({exitAfter: 1});
  const child = spawn('sh', [fx.paths.runner], {
    cwd: fx.root,
    env: {...fx.env, MOCK_NETWORK_EXIT: '1'},
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const marker = path.join(fx.paths.runDir, 'xray.ready');
  assert.equal(
    await waitFor(async () => {
      try {
        await access(marker);
        return true;
      } catch {
        return false;
      }
    }),
    true
  );
  await waitForExit(child, 'runner did not exit after Xray crash');
  assert.equal(
    await readFile(marker, 'utf8').then((text) => text.includes('pid=')),
    true
  );
  assert.match(
    await readFile(fx.env.XRAY_LOG_FILE, 'utf8'),
    /readiness marker retained/
  );
});

test('runner keeps its Xray child alive until signal cleanup succeeds', async () => {
  const fx = await fixture();
  const child = spawn('sh', [fx.paths.runner], {
    cwd: fx.root,
    env: fx.env,
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const marker = path.join(fx.paths.runDir, 'xray.ready');
  assert.equal(
    await waitFor(async () => {
      try {
        await access(marker);
        return true;
      } catch {
        return false;
      }
    }),
    true
  );
  const ready = Object.fromEntries(
    (await readFile(marker, 'utf8'))
      .trim()
      .split('\n')
      .map((line) => line.split('='))
  );
  const xrayPid = Number(ready.pid);
  await writeFile(fx.env.MOCK_NETWORK_FAIL_FILE, 'fail\n', {mode: 0o600});
  assert.ok(child.kill('SIGTERM'));
  assert.ok(
    await waitFor(async () => {
      const log = await readFile(fx.env.XRAY_LOG_FILE, 'utf8').catch(() => '');
      return log.includes(
        'keeping Xray alive until Vasle traffic interception cleanup succeeds'
      );
    }),
    'runner should report failed cleanup before the retry'
  );
  assert.equal(
    child.exitCode,
    null,
    'runner must remain until cleanup is possible'
  );
  assert.doesNotThrow(
    () => process.kill(xrayPid, 0),
    'Xray child must remain available to routed traffic'
  );
  await rm(fx.env.MOCK_NETWORK_FAIL_FILE);
  await waitForExit(child, 'runner did not stop after cleanup recovered');
  assert.equal(child.exitCode, 0);
  assert.equal(
    await waitFor(async () => {
      try {
        await access(marker);
        return false;
      } catch {
        return true;
      }
    }),
    true
  );
});
