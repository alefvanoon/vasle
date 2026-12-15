import {readFile, writeFile} from 'node:fs/promises';

// Ucode resolves functions in declaration order. Package one rpcd plugin so
// the background worker and rpcd always load the same implementation.
const units = [
  'storage',
  'settings',
  'validation',
  'dns-routing',
  'profiles',
  'services',
  'activation',
  'status',
  'subscriptions',
  'servers',
  'providers',
  'diagnostics',
  'recovery',
  'preferences',
  'firefox',
  'operations',
  'rpc',
];
const target = 'root/usr/share/rpcd/ucode/luci.vasle.uc';
const sources = await Promise.all(
  units.map((name) => readFile(`backend/${name}.uc`, 'utf8'))
);
const output = sources.join('\n');
if (process.argv.includes('--check')) {
  if ((await readFile(target, 'utf8')) !== output)
    throw new Error('RPC plugin is stale. Run npm run build:rpc.');
} else {
  await writeFile(target, output);
}
