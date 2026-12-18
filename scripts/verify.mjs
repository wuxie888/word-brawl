import { strict as assert } from 'node:assert';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';

const root = new URL('../', import.meta.url);
const bytes = name => readFile(new URL(name, root));
const read = async name => (await bytes(name)).toString();
const offline = await read('dist/单词大作战.html');
const web = await read('dist/site/index.html');
function manifest(html, name) {
  const line = html.split('\n').find(s => s.startsWith('globalThis.' + name + '='));
  assert.ok(line, 'Missing ' + name);
  return JSON.parse(line.slice(line.indexOf('=') + 1, -1));
}
const images = manifest(offline, '__WORD_BRAWL_ART__');
const files = manifest(web, '__WORD_BRAWL_FILES__');
const hashes = manifest(web, '__WORD_BRAWL_HASHES__');
assert.deepEqual(Object.keys(files), Object.keys(images));
assert.ok(Object.keys(images).length > 0);
assert.ok(!web.includes('globalThis.__WORD_BRAWL_ART__='));
const staticMarkup = offline.replace(/<script>[\s\S]*?<\/script>/g,'');
assert.ok(!/<(?:script|img|link)\b[^>]*\s(?:src|href)="(?!data:)/i.test(staticMarkup));
for (const html of [web, offline]) {
  const script = html.match(/<script>\n([\s\S]+?)\n<\/script>/)?.[1];
  assert.ok(script);
  new Script(script);
  for (const path of ['LICENSE', 'docs/licenses/Reicon-MIT.txt', 'docs/licenses/Motion-Anything-Apache-2.0.txt']) {
    assert.ok(html.includes(await read(path)), path);
  }
}
assert.deepEqual((await readdir(new URL('dist/site/',root))).sort(), ['assets','cover.jpg','index.html']);
const deployed = await readdir(new URL('dist/site/assets/',root));
assert.deepEqual(deployed.map(n=>'assets/'+n).sort(), Object.values(files).sort());
for (const [key, path] of Object.entries(files)) {
  const original = await bytes('assets/' + key);
  assert.deepEqual(hashes[key], [createHash('sha256').update(original).digest('hex'), original.length]);
  const hash = hashes[key][0].slice(0,12);
  assert.equal(path, 'assets/' + key.slice(0, -5) + '.' + hash + '.webp');
  assert.ok(original.equals(Buffer.from(images[key], 'base64')), 'Offline image mismatch ' + key);
  assert.ok(original.equals(await bytes('dist/site/' + path)), 'Web image mismatch ' + key);
}
assert.ok((await bytes('dist/site/cover.jpg')).equals(await bytes('docs/media/cover.jpg')));
console.log('Verified web and offline bundles, notices, cover and ' + deployed.length + ' matching images.');
