import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('release history check rejects deleted private paths without printing names', (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'vasle-history-'));
  t.after(() => fs.rmSync(cwd, {recursive: true, force: true}));
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      {cwd}
    );
  const check = () =>
    spawnSync('sh', [path.resolve('tools/check-history.sh')], {
      cwd,
      encoding: 'utf8',
    });
  git('init', '-q');
  git('commit', '--allow-empty', '-qm', 'clean');
  assert.equal(check().status, 0);
  const file = 'fixture.tar.gz';
  fs.writeFileSync(path.join(cwd, file), 'fixture');
  git('add', '-f', file);
  git('commit', '-qm', 'fixture');
  git('rm', file);
  git('commit', '-qm', 'delete');
  const result = check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /restricted path/);
  assert.ok(!result.stderr.includes(file));
});
