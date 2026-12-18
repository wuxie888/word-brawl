import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answer, createMatch, releaseSuper, step, togglePause } from '../src/battle.mjs';
import { fighterFrame, impactDelay, strikeSteps } from '../src/battle-motion.mjs';
import { createArena, finishArena, landArenaStrike, queueArenaStrike, sampleArena } from '../src/arena.mjs';
import { builtins, defaults, playable, textToWords, validateImport } from '../src/words.mjs';

const start = (settings = {}) => {
  const match = createMatch({ ...defaults, mode: 'en', seconds: 0, ...settings }, builtins[0].words, 0, () => .58);
  step(match, 2800);
  return match;
};
const rightIndex = fighter => fighter.question.options.indexOf(fighter.question.answer);

test('both players can submit at the same time and each impact counts', () => {
  const match = start();
  for (let side = 0; side < 2; side++) {
    assert.equal(answer(match, side, rightIndex(match.players[side]), 2810), true);
    assert.equal(answer(match, side, 0, 2810), false);
  }
  const contact = 2810 + impactDelay.attack;
  step(match, contact - 1);
  assert.deepEqual(match.players.map(fighter => fighter.hp), [1800, 1800]);
  step(match, contact);
  assert.deepEqual(match.players.map(fighter => fighter.hp), [1690, 1690]);
});

test('the contact frame starts on the same cue as damage for normal and super attacks', () => {
  const match = start();
  for (const pose of ['attack', 'super']) {
    const delay = impactDelay[pose];
    assert.equal(fighterFrame(pose, delay - 1, true, false, 'spring'), pose === 'attack' ? 'windup' : 'special-launch');
    assert.equal(fighterFrame(pose, delay, true, false), pose === 'attack' ? 'contact' : 'special-impact');
    assert.equal(fighterFrame(pose, delay + 260, true, false), pose === 'attack' ? 'recover' : 'step-reset');
  }
  match.players[0].energy = 3;
  assert.equal(releaseSuper(match, 0, 2810), true);
  step(match, 2810 + impactDelay.super - 1);
  assert.equal(match.players[1].hp, 1800);
  step(match, 2810 + impactDelay.super);
  assert.equal(match.players[1].hp, 1490);
  assert.equal(fighterFrame('idle', 2350, true, true), 'guard-low');
  assert.equal(fighterFrame('idle', 2350, true, false), 'guard-high');
});

test('both fighters close to contact range, recoil, then return to their guards', () => {
  const arena = createArena(0, [{ style: 'strike' }, { style: 'kick' }]);
  const reach = .13;
  const base = sampleArena(arena, 3000, reach);
  for (let side = 0; side < 2; side++) queueArenaStrike(arena, side, 'attack', 3000);
  const hitAt = 3000 + impactDelay.attack;
  const contact = sampleArena(arena, hitAt, reach);
  // A simultaneous clash meets fist to foot in the middle. A one-sided
  // attack needs to travel further, all the way to the opponent's torso.
  assert.ok(Math.abs(contact[1].x - contact[0].x - reach * 1.5) < .001);
  assert.ok(Math.abs(contact[1].x + contact[0].x - 1) < .001);
  assert.ok(contact[0].x > base[0].x && contact[1].x < base[1].x);
  for (let side = 0; side < 2; side++) {
    const point = landArenaStrike(arena, side, hitAt, reach, { heavy: false, shield: false });
    assert.ok(point.x > contact[0].x && point.x < contact[1].x);
  }
  const after = sampleArena(arena, hitAt + 270, reach);
  assert.ok(after[0].x < base[0].x && after[1].x > base[1].x);
  assert.deepEqual(sampleArena(arena, 4700, reach).map(fighter => fighter.x), base.map(fighter => fighter.x));
});

test('follow-up attacks close to a displaced defender and a knockout preserves contact positions', () => {
  const arena = createArena(0, [{ style: 'strike' }, { style: 'kick' }]);
  const reach = .14;
  queueArenaStrike(arena, 0, 'attack', 3000);
  landArenaStrike(arena, 1, 3000 + impactDelay.attack, reach, { heavy: false, shield: false });
  queueArenaStrike(arena, 0, 'super', 3320);
  const contactAt = 3320 + impactDelay.super;
  const [before, defender] = sampleArena(arena, contactAt, reach);
  assert.ok(defender.x > .69);
  assert.ok(Math.abs(defender.x - before.x - reach * .93) < .001);
  finishArena(arena, 0, contactAt, reach, false);
  const knockout = sampleArena(arena, contactAt, reach);
  assert.deepEqual(knockout.map(fighter => fighter.x), [before.x, defender.x]);
  assert.deepEqual(knockout.map(fighter => fighter.pose), ['win', 'down']);
});

test('normal attacks reach a grounded plant before contact, and a flying kick plants before takeoff', () => {
  const arena = createArena(0, [{ id: 'ember', style: 'strike', animated: true }, { id: 'spring', style: 'kick', animated: true }]);
  const reach = .14;
  const byTime = (at, side) => sampleArena(arena, at, reach)[side];
  queueArenaStrike(arena, 0, 'attack', 3000);
  const push = byTime(3000 + strikeSteps.attack.drive, 0);
  const plant = byTime(3000 + strikeSteps.attack.plant, 0);
  const contact = byTime(3000 + impactDelay.attack, 0);
  assert.equal(push.foot, 'push');
  assert.equal(plant.foot, 'plant');
  assert.ok(push.x < plant.x);
  assert.equal(contact.x, plant.x);
  assert.ok(Math.abs(plant.lift) < .001);
  assert.equal(fighterFrame('attack', plant.elapsed, true, false, 'ember'), 'step-brake');
  queueArenaStrike(arena, 1, 'super', 3800);
  const takeoff = 3800 + strikeSteps.super.takeoff;
  const grounded = byTime(takeoff - 1, 1);
  const airborne = byTime(takeoff + 32, 1);
  assert.ok(Math.abs(grounded.lift) < .001);
  assert.ok(airborne.lift > .07);
  assert.equal(fighterFrame('super', grounded.elapsed, true, false, 'spring'), 'step-brake');
  assert.equal(fighterFrame('super', airborne.elapsed, true, false, 'spring'), 'special-launch');
});

test('a super chained during a normal hit keeps the fighter at contact distance', () => {
  const arena = createArena(0, [{ id: 'ember', style: 'strike', animated: true }, { id: 'spring', style: 'kick', animated: true }]);
  const reach = .14;
  queueArenaStrike(arena, 0, 'attack', 3000, reach);
  const hitAt = 3000 + impactDelay.attack;
  landArenaStrike(arena, 1, hitAt, reach, { heavy: false, shield: false });
  queueArenaStrike(arena, 0, 'super', hitAt + 7, reach);
  const before = sampleArena(arena, hitAt + 45, reach)[0];
  const after = sampleArena(arena, hitAt + 46, reach)[0];
  assert.equal(before.pose, 'attack');
  assert.equal(after.pose, 'super');
  assert.ok(Math.abs(after.x - before.x) < .015);
});

test('pause preserves the remaining question time and delayed strike', () => {
  const match = start({ seconds: 5 });
  answer(match, 0, rightIndex(match.players[0]), 3000);
  togglePause(match, 3100);
  step(match, 10000);
  assert.equal(match.players[1].hp, 1800);
  assert.equal(answer(match, 1, 0, 10000), false);
  togglePause(match, 10000);
  const contact = 9900 + impactDelay.attack;
  step(match, contact - 1);
  assert.equal(match.players[1].hp, 1800);
  step(match, contact);
  assert.equal(match.players[1].hp, 1690);
  assert.equal(match.players[1].timeout, 0);
  step(match, 14700);
  assert.equal(match.players[1].timeout, 1);
});

test('missed word returns mid-match and is marked resolved after a correct answer', () => {
  const match = start();
  const fighter = match.players[0];
  const missed = fighter.question.word.en;
  answer(match, 0, (rightIndex(fighter) + 1) % 4, 2801);
  let now = 3600;
  step(match, now);
  for (let index = 0; index < 2; index++) {
    answer(match, 0, rightIndex(fighter), now + 1);
    now += 600;
    step(match, now);
  }
  assert.equal(fighter.question.word.en, missed);
  assert.equal(fighter.question.review, true);
  answer(match, 0, rightIndex(fighter), now + 1);
  assert.equal(fighter.misses.get(missed).resolved, true);
  assert.equal(releaseSuper(match, 0, now + 5), true);
  assert.equal(releaseSuper(match, 0, now + 6), false);
});

test('normal lethal hit consumes the shield and the next hit produces a result', () => {
  const match = start({ length: 'short' });
  const [, defender] = match.players;
  defender.hp = 55;
  answer(match, 0, rightIndex(match.players[0]), 2810);
  step(match, 2810 + impactDelay.attack);
  assert.equal(defender.hp, 1);
  assert.equal(defender.shield, false);
  step(match, 3300);
  answer(match, 0, rightIndex(match.players[0]), 3301);
  const contact = 3301 + impactDelay.attack;
  step(match, contact);
  assert.equal(match.phase, 'finishing');
  assert.equal(match.winner, 0);
  step(match, contact + 1100);
  assert.equal(match.phase, 'ended');
});

test('pasted two-column vocabulary and JSON round-trip preserve multiword entries', () => {
  const parsed = textToWords('take off\t脱下\nlook after 照顾\napple, 苹果\nbook 书\nTAKE OFF\t重复');
  assert.equal(parsed.rejected, 1);
  assert.equal(playable(parsed.words), true);
  const imported = validateImport({ lists: [{ name: '测试单元', grade: '小学', words: parsed.words }] });
  assert.deepEqual(imported[0].words, parsed.words);
  assert.throws(() => validateImport({ lists: [{ name: '失败', words: parsed.words.slice(0, 3) }] }));
});
