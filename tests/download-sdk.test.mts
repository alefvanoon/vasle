import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('SDK fallback rejects errors and corrupt mirrors before replacing output', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vasle-sdk-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const out = path.join(dir, 'archive');
  fs.writeFileSync(
    path.join(dir, 'curl'),
    `#!/bin/sh
while [ "$1" != --output ]; do shift; done
case "$3" in
  https://downloads.openwrt.org/*) exit 22 ;;
  https://archive.openwrt.org/*) printf corrupt >"$2" ;;
  https://mirror-03.infra.openwrt.org/*) printf verified >"$2" ;;
  *) exit 1 ;;
esac
`,
    {mode: 0o700}
  );
  const run = (data: string) =>
    spawnSync(
      'sh',
      [
        'tools/download-sdk.sh',
        '23.05.6',
        'sdk.tar.xz',
        createHash('sha256').update(data).digest('hex'),
        out,
      ],
      {
        encoding: 'utf8',
        env: {...process.env, PATH: dir + ':' + process.env.PATH},
      }
    );
  const success = run('verified');
  assert.equal(success.status, 0, success.stderr);
  assert.match(success.stderr, /SHA-256 mismatch/);
  assert.equal(fs.readFileSync(out, 'utf8'), 'verified');
  fs.writeFileSync(out, 'original');
  assert.equal(run('unavailable').status, 1);
  assert.equal(fs.readFileSync(out, 'utf8'), 'original');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['archive', 'curl']);
});
