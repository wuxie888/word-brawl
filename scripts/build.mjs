import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile, rm, copyFile } from 'node:fs/promises';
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

let css = await read('src/styles.css');
for (const [rule, file] of css.matchAll(/^@import ['"]\.\/([\w-]+\.css)['"];$/gm)) {
  const imported = await read('src/' + file);
  css = css.replace(rule, () => imported);
}
const notices = [
  await read('LICENSE'),
  'Motion Anything / nexu.io — Button Press and Click Spark, adapted for match timing and two-player input.',
  await read('docs/licenses/Motion-Anything-Apache-2.0.txt'),
  'Reicon — volume, mute and lightning icons.',
  await read('docs/licenses/Reicon-MIT.txt')
].join('\n\n');
const base = (await read('index.html'))
  .replace('</head>', () => '<script type="text/plain" id="third-party-licenses">\n' + notices + '\n</script>\n  </head>')
  .replace('<link rel="stylesheet" href="src/styles.css">', () => '<style>\n' + css + '\n</style>');

function page(manifest, head = '') {
  const script = manifest + ';\n' + logic;
  const html = base.replace('</title>', () => '</title>' + head)
    .replace('<script type="module" src="src/app.mjs"></script>', () => '<script>\n' + script.replace(/<\/script/gi, '<\\/script') + '\n</script>');
  if (html.includes('@import ') || /<(?:link|script) [^>]*(href|src)="src\//.test(html)) throw new Error('Unbundled source');
  return html;
}

// Keep the offline file portable. Only the network edition uses external
// images, with relative paths for project sites and content-based filenames.
const offline = page('globalThis.__WORD_BRAWL_ART__=' + JSON.stringify(images));
const site = root + 'dist/site/';
await rm(site, { recursive: true, force: true });
await mkdir(site + 'assets', { recursive: true });
await writeFile(root + 'dist/单词大作战.html', offline);
console.log('dist/单词大作战.html (' + (Buffer.byteLength(offline) / 1048576).toFixed(1) + ' MiB, ' + required.size + ' images)');

const hashes = {};
const files = Object.fromEntries(await Promise.all(Object.keys(images).map(async key => {
  const bytes = Buffer.from(images[key], 'base64');
  hashes[key] = [createHash('sha256').update(bytes).digest('hex'), bytes.length];
  const hash = hashes[key][0].slice(0, 12);
  const file = 'assets/' + key.slice(0, -5) + '.' + hash + '.webp';
  await writeFile(site + file, bytes);
  return [key, file];
})));
await copyFile(root + 'docs/media/cover.jpg', site + 'cover.jpg');
const publicUrl = new URL(process.env.WORD_BRAWL_PUBLIC_URL || JSON.parse(await read('package.json')).homepage);
if (!publicUrl.pathname.endsWith('/')) publicUrl.pathname += '/';
const title = base.match(/<title>([^<]+)<\/title>/)[1];
const description = base.match(/name="description" content="([^"]+)"/)[1];
const cover = new URL('cover.jpg', publicUrl).href;
const tags = [
  '<link rel="canonical" href="' + publicUrl.href + '">',
  '<link rel="preload" as="image" href="' + files['logo.webp'] + '">',
  '<link rel="preload" as="image" media="(aspect-ratio > 6/5)" href="' + files['faceoff.webp'] + '">',
  '<link rel="preload" as="image" media="(max-aspect-ratio: 6/5)" href="' + files['vertical.webp'] + '">',
  '<meta property="og:type" content="website">',
  '<meta property="og:locale" content="zh_CN">',
  '<meta property="og:title" content="' + title + '">',
  '<meta property="og:description" content="' + description + '">',
  '<meta property="og:url" content="' + publicUrl.href + '">',
  '<meta property="og:image" content="' + cover + '">',
  '<meta property="og:image:width" content="1774">',
  '<meta property="og:image:height" content="887">',
  '<meta property="og:image:alt" content="铆钉与跳线在上海天际线前对决">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<meta name="twitter:title" content="' + title + '">',
  '<meta name="twitter:description" content="' + description + '">',
  '<meta name="twitter:image" content="' + cover + '">'
];
const web = page('globalThis.__WORD_BRAWL_FILES__=' + JSON.stringify(files) +
  ';\nglobalThis.__WORD_BRAWL_HASHES__=' + JSON.stringify(hashes), '\n    ' + tags.join('\n    '));
await writeFile(site + 'index.html', web);
console.log('dist/site/index.html (' + (Buffer.byteLength(web)/1024).toFixed(1) + ' KiB, separate images)');
