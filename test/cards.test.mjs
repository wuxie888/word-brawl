import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareCards } from '../src/match-view.mjs';
import { builtins } from '../src/words.mjs';

test('picture decks decode before the clock and keep independent nodes for simultaneous prompts', async t => {
  const original = Object.getOwnPropertyDescriptors(globalThis);
  t.after(() => {
    for (const key of ['Image', 'document']) {
      if (original[key]) Object.defineProperty(globalThis, key, original[key]);
      else delete globalThis[key];
    }
  });
  const queue = [];
  globalThis.document = { baseURI: 'https://example.org/word-brawl/' };
  globalThis.Image = class {
    decode() { return new Promise(resolve => queue.push(resolve)); }
  };
  const [list] = builtins;
  let started = false;
  const loading = prepareCards(list).then(decks => { started = true; return decks; });
  assert.equal(queue.length, list.words.length * 2);
  while (queue.length > 1) queue.pop()();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(started, false);
  queue.pop()();
  const [left, right] = await loading;
  for (const { en } of list.words) {
    assert.notEqual(left.get(en), right.get(en));
    assert.equal(left.get(en).src, right.get(en).src);
    assert.ok(left.get(en).src.startsWith('https://example.org/word-brawl/assets/'));
  }
  globalThis.Image = class { async decode() { throw new Error('network'); } };
  await assert.rejects(prepareCards(list), /图卡 .* 未能载入/);
});
