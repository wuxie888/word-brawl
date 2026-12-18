import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { heroes } from '../src/art.mjs';
import { entranceSheets, makeCels, celName } from '../src/sprites.mjs';
import { transfer, transferred } from '../src/delivery.mjs';
import { prepareEntry } from '../src/entry.mjs';
import { builtins } from '../src/words.mjs';

function mock(t, key, value) {
  const old = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { value, configurable:true });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, key, old);
    else delete globalThis[key];
  });
}

test('every walk-in and guard pose for the 50 fighters fits in the opening sheets', () => {
  for (const hero of heroes) {
    const cels = makeCels(hero);
    for (const pose of ['idle', 'enter']) for (const reduced of [true, false]) {
      for (let elapsed = 0; elapsed <= 2600; elapsed += 10) {
        const name = celName({ pose, elapsed, combo:0 }, hero, reduced);
        assert.ok(entranceSheets(hero).includes(cels[name].sheet), hero.id + ' ' + name);
      }
    }
  }
});

test('walk-in can begin early, but the answer gate awaits the last effect AND card on both sides', async t => {
  mock(t, 'document', { baseURI:'https://example.org/' });
  let finishHit;
  const cards = [];
  mock(t, 'Image', class {
    set src(url) {
      this.card = url.includes('produce-apple');
      if (url.includes('impact.')) finishHit = () => this.onload();
      else queueMicrotask(() => this.onload?.());
    }
    async decode() { if (this.card) await new Promise(resolve => cards.push(resolve)); }
  });
  const entry = prepareEntry(heroes.slice(0,2),'skyline',builtins[0]);
  let ready = false;
  entry.ready.then(() => { ready = true; });
  const start = await entry.enter;
  assert.ok(start.images['spring-stance']);
  assert.ok(!start.images.impact && !ready);
  finishHit();
  cards.pop()();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(!ready && start.images.impact);
  cards.pop()();
  const pack = await entry.ready;
  assert.equal(pack.images, start.images);
  assert.equal(pack.decks.length, 2);
  assert.equal(entry.progress(), 1);
});

const original = 'test artwork';
function manifest(t, file) {
  const hash = createHash('sha256').update(original).digest('hex');
  mock(t, '__WORD_BRAWL_FILES__', { [file]: 'assets/' + file });
  mock(t, '__WORD_BRAWL_HASHES__', { [file]: [hash, original.length] });
}

test('partial progress, one in-flight transfer, byte verification and session reuse', async t => {
  const file = 'shared.webp', url = 'https://example.org/' + file;
  manifest(t, file);
  let send, requests = 0;
  mock(t, 'fetch', async () => {
    requests++;
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(original.slice(0,5)));
        send = () => {
          controller.enqueue(new TextEncoder().encode(original.slice(5)));
          controller.close();
        };
      }
    }));
  });
  const a = transfer(file, url);
  const b = transfer(file, url);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(transferred(file),5);
  send();
  const source = await a;
  assert.equal(await b, source);
  assert.equal(await transfer(file,url), source);
  assert.equal(requests,1);
  assert.match(source,/^blob:/);
});

test('same-length corruption is rejected, a retry bypasses cache, and failure is not sticky', async t => {
  const file = 'corrupt.webp', url = 'https://example.org/' + file;
  manifest(t,file);
  const calls = [];
  mock(t, 'fetch', async (target,init) => {
    calls.push(init.cache);
    return new Response(calls.length < 3 ? original.toUpperCase() : original);
  });
  await assert.rejects(transfer(file,url), /无法读取/);
  assert.deepEqual(calls, ['default','reload']);
  assert.match(await transfer(file,url), /^blob:/);
});

test('a verified copy on Pages can rescue a stalled retry without leaking credentials', async t => {
  const file = 'rescue.webp', url = 'https://wordbrawl.wuxie.space/' + file;
  manifest(t,file);
  mock(t, 'location', { origin:'https://wordbrawl.wuxie.space' });
  let attempts = 0;
  let stopped = false;
  mock(t, 'fetch', async (target, options) => {
    if (String(target).includes('github.io')) {
      assert.equal(options.credentials,'omit');
      assert.equal(options.referrerPolicy,'no-referrer');
      return new Response(original);
    }
    if (++attempts === 1) throw new Error('interrupted');
    return new Promise((resolve,reject) => options.signal.addEventListener('abort', () => {
      stopped = true;
      reject(new Error('superseded'));
    }));
  });
  const result = await transfer(file,url);
  assert.match(result, /^blob:/);
  assert.equal(stopped,true);
});

test('a production mirror that cannot be reached never blocks a healthy origin retry', async t => {
  const file = 'failover.webp', url = 'https://wordbrawl.wuxie.space/' + file;
  manifest(t,file);
  mock(t, 'location', { origin:'https://wordbrawl.wuxie.space' });
  let count = 0;
  mock(t, 'fetch', async (target, options) => {
    assert.equal(options.credentials,'omit');
    if (String(target).includes('github.io')) throw new Error('unreachable');
    if (++count === 1) throw new Error('interrupted');
    return new Response(original);
  });
  assert.match(await transfer(file,url), /^blob:/);
  assert.equal(count,2);
});
