import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { heroes, illustrated, stages, closeup } from '../src/art.mjs';
import { sheetsFor } from '../src/sprites.mjs';
import { builtins } from '../src/words.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFile(root + file, 'utf8');
const required = new Set(['faceoff', 'vertical', 'logo', 'versus', 'callouts', 'impact', 'ultimates']);
for (const stage of stages) required.add(stage.id);
for (const hero of heroes) {
  required.add('p-' + hero.id);
  required.add(closeup(hero).sheet);
  for (const sheet of sheetsFor(hero)) required.add(sheet);
}
for (const list of builtins.filter(item => illustrated.has(item.id))) {
  for (const { en } of list.words) required.add(list.id + '-' + en.toLowerCase().replaceAll(' ', '-'));
}
const images = Object.fromEntries(await Promise.all([...required].map(async name => {
  const file = name + '.webp';
  const contents = await readFile(root + 'assets/' + file);
  if (contents.toString('ascii', 8, 12) !== 'WEBP') throw new Error('Invalid image: ' + file);
  return [file, contents.toString('base64')];
})));

// This project uses static named imports and exports only. Each module keeps
// its own scope in the single-file edition. A source syntax change fails the
// build rather than producing a silent, blank classroom screen.
const modules = new Map();
async function bundle(name) {
  if (modules.has(name)) return;
  const code = await read('src/' + name + '.mjs');
  const imports = /^import\s+\{([^}]+)\}\s+from\s+['"]\.\/([\w-]+)\.mjs['"];?$/gm;
  for (const [, , dependency] of code.matchAll(imports)) await bundle(dependency);
  const exported = [];
  const source = code.replace(imports, (_, bindings, source) =>
    'const {' + bindings + '} = modules[' + JSON.stringify(source) + '];')
    .replace(/^export ((?:async )?(?:const|class|function) (\w+))/gm, (_, statement, id) => {
      exported.push(id);
      return statement;
    });
  modules.set(name, 'modules[' + JSON.stringify(name) + '] = (() => {\n' + source +
    '\nreturn {' + exported.join(',') + '};\n})();');
}
await bundle('app');
const logic = '(() => {\n"use strict";\nconst modules = {};\n' + [...modules.values()].join('\n') + '\n})();';
new Script(logic);
const script = 'globalThis.__WORD_BRAWL_ART__=' + JSON.stringify(images) + ';\n' + logic;

let css = await read('src/styles.css');
for (const [rule, file] of css.matchAll(/^@import ['"]\.\/([\w-]+\.css)['"];$/gm)) {
  const imported = await read('src/' + file);
  css = css.replace(rule, () => imported);
}
const notices = [
  'Motion Anything / nexu.io — Button Press and Click Spark, adapted for match timing and two-player input.',
  await read('docs/licenses/Motion-Anything-Apache-2.0.txt'),
  'Reicon — volume, mute and lightning icons.',
  await read('docs/licenses/Reicon-MIT.txt')
].join('\n\n');
const html = (await read('index.html'))
  .replace('</head>', () => '<script type="text/plain" id="third-party-licenses">\n' + notices + '\n</script>\n  </head>')
  .replace('<link rel="stylesheet" href="src/styles.css">', () => '<style>\n' + css + '\n</style>')
  .replace('<script type="module" src="src/app.mjs"></script>', () => '<script>\n' + script.replace(/<\/script/gi, '<\\/script') + '\n</script>');
if (html.includes('@import ') || /<(?:link|script) [^>]*(href|src)="src\//.test(html)) throw new Error('Unbundled source');
await mkdir(root + 'dist', { recursive: true });
await writeFile(root + 'dist/单词大作战.html', html);
console.log('dist/单词大作战.html (' + (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB, ' + required.size + ' images)');
