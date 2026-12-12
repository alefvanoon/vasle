import {readFile, writeFile} from 'node:fs/promises';

const resources = 'htdocs/luci-static/resources';
const build = 'build/frontend';
const banner = '// Generated from frontend/ by npm run build.\n';
const strict = "'use strict';\n";
const check = process.argv.includes('--check');

async function compiled(file: string) {
  const code = await readFile(`${build}/${file}.js`, 'utf8');
  // LuCI supplies its own module loader. A local exports object receives the
  // TypeScript exports without introducing a runtime CommonJS dependency.
  if (!code.startsWith('"use strict";\n') || /\brequire\(/.test(code)) {
    throw new Error(`Unexpected compiler output for ${file}`);
  }
  return code.slice('"use strict";\n'.length);
}

async function output(
  file: string,
  dependencies: string[],
  body: string,
  result: string
) {
  const directives = dependencies
    .map((name) => `'require ${name}';\n`)
    .join('');
  const target = `${resources}/${file}.js`;
  const content = `${banner}${strict}${directives}\n{\nconst exports = {};\n${body}\nreturn ${result};\n}\n`;
  if (!check) {
    await writeFile(target, content);
  } else if ((await readFile(target, 'utf8')) !== content) {
    throw new Error(`${target} is stale. Run npm run build.`);
  }
}

await output(
  'vasle/profile',
  ['baseclass'],
  await compiled('profile'),
  'baseclass.extend(exports)'
);
await output(
  'view/vasle',
  ['view', 'rpc', 'ui', 'poll', 'vasle.profile as profile'],
  (await compiled('i18n')) +
    (await compiled('components')) +
    (await compiled('servers')) +
    (await compiled('rpc')) +
    (await compiled('actions')) +
    (await compiled('view')),
  'exports.createView({translate: exports.translate, actions: exports.createActions, visibleServers: exports.visibleServers, components: exports.createComponents, view, ui, poll, profile, element: E, resource: (name) => L.resource(name), api: exports.createApi(rpc)})'
);
