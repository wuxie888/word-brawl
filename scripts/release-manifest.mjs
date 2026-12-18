// The mirror only fetches verified static files. It never checks out or executes repository code.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';

const { GITHUB_SHA: commit, GITHUB_RUN_NUMBER: run } = process.env;
if (!/^[0-9a-f]{40}$/.test(commit) || !/^[1-9]\d*$/.test(run)) throw new Error('Invalid release identity');

const site = new URL('../dist/site/', import.meta.url);
const assets = await readdir(new URL('assets/', site));
const files = {};
for (const path of ['index.html', 'cover.jpg', ...assets.sort().map(name => 'assets/' + name)]) {
  const content = await readFile(new URL(path, site));
  files[path] = createHash('sha256').update(content).digest('hex');
}
await writeFile(new URL('release.json', site), JSON.stringify({ commit, run: Number(run), files }) + '\n');
