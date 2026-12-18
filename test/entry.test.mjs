import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareEntry } from '../src/entry.mjs';
import { heroes } from '../src/art.mjs';
import { builtins } from '../src/words.mjs';

test('preparing the same match shares pending requests, reports ready assets and retries failure', async t => {
  const original = Object.getOwnPropertyDescriptors(globalThis);
  t.after(() => {
    for (const key of ['Image','document']) {
      if (original[key]) Object.defineProperty(globalThis,key,original[key]);
      else delete globalThis[key];
    }
  });
  let fail = true;
  let requests = 0;
  globalThis.document = { baseURI:'https://example.org/word-brawl/' };
  globalThis.Image = class {
    set src(url) {
      this.url = url;
      requests++;
      queueMicrotask(() => {
        if (fail && url.includes('impact.webp')) this.onerror();
        else this.onload?.();
      });
    }
    async decode() {}
  };
  const prepare = () => prepareEntry(heroes.slice(0,2),'skyline',builtins[0]);
  const first = prepare();
  assert.equal(prepare(), first);
  await assert.rejects(first.ready, /impact/);
  fail = false;
  const next = prepare();
  assert.notEqual(next,first);
  const progress = [];
  next.onProgress = done => progress.push(done);
  const result = await next.ready;
  assert.equal(next.completed, next.total);
  assert.equal(next.total, Object.keys(result.images).length + builtins[0].words.length);
  assert.deepEqual(progress, Array.from({length:next.total},(_,i) => i+1));
  const before = requests;
  assert.equal((await prepare().ready).decks, result.decks);
  assert.equal(requests,before);
  const other = prepareEntry(heroes.slice(0,2),'shrine');
  assert.notEqual(next, other);
  const otherAssets = await other.ready;
  assert.ok(otherAssets.images.shrine);
  assert.equal(otherAssets.decks,null);
  assert.equal(other.total,other.completed);
});
