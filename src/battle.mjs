import { shuffled } from './words.mjs';
import { impactDelay, hitHold } from './battle-motion.mjs';

const maxHealth = { short: 1150, normal: 1800, long: 2600 };
const comboDamage = [110, 160, 215];
export const superDamage = 310;
const healAmount = 90;
const limitCharge = 3;

function player(hp, words, rng) {
  return {
    hp, shield: true, energy: 0, combo: 0, best: 0, correct: 0, wrong: 0, timeout: 0, damage: 0,
    deck: shuffled(words, rng), question: null, feedback: null,
    misses: new Map(), readyAt: 0, sequence: 0, last: null, nextAt: 0, endsAt: Infinity
  };
}

function newQuestion(match, fighter, now) {
  const { words, rng, settings } = match;
  const review = [...fighter.misses.values()].find(item => !item.resolved && item.due <= fighter.sequence && item.word.en !== fighter.last);
  if (!fighter.deck.length) fighter.deck = shuffled(words, rng);
  const next = fighter.deck.findIndex(word => word.en !== fighter.last);
  const word = review?.word ?? fighter.deck.splice(Math.max(0, next), 1)[0];
  const mode = settings.mode === 'mix' ? (rng() < .5 ? 'en' : 'zh') : settings.mode;
  const field = mode === 'en' ? 'zh' : 'en';
  const answers = new Set([word[field]]);
  for (const choice of shuffled(words, rng)) {
    // A teacher may enter several English synonyms with one explanation.
    // Never offer two translations of the prompt as competing answers.
    if (mode === 'zh' && choice.zh === word.zh) continue;
    answers.add(choice[field]);
    if (answers.size === 4) break;
  }
  fighter.sequence++;
  fighter.last = word.en;
  fighter.question = {
    id: fighter.sequence, options: shuffled([...answers], rng), answer: word[field],
    prompt: mode === 'en' ? word.en : mode === 'zh' ? word.zh : null, word, review: !!review
  };
  fighter.feedback = null;
  fighter.endsAt = settings.seconds ? now + settings.seconds * 1000 : Infinity;
  fighter.nextAt = Infinity;
}

export function createMatch(settings, words, now, rng = Math.random) {
  const hp = maxHealth[settings.length] ?? maxHealth.normal;
  return {
    players: [player(hp, words, rng), player(hp, words, rng)],
    settings, hp, words, rng, phase: 'countdown', startAt: now + 2800,
    pausedAt: null, pending: [], events: [], resultAt: Infinity, winner: null
  };
}

// Inputs stay independent. A super entered during the third answer is buffered
// until the contact pose has played. Both damage and animation use this clock.
function planStrike(match, side, type, amount, now, word) {
  const fighter = match.players[side];
  const at = Math.max(now, fighter.readyAt);
  const contact = at + impactDelay[type];
  const combo = fighter.combo;
  fighter.readyAt = contact + hitHold[type];
  match.pending.push({ side, amount, at: contact, super: type === 'super', combo });
  match.events.push({ type, side, at, combo, word, inputAt: now });
}

function resolveAnswer(match, side, index, now, timedOut = false) {
  const fighter = match.players[side];
  const { question } = fighter;
  const other = match.players[1 - side];
  const correct = !timedOut && question.options[index] === question.answer;
  fighter.feedback = { index, correct, timedOut };
  fighter.endsAt = Infinity;
  fighter.nextAt = now + (correct ? 490 : 760);
  if (correct) {
    fighter.correct++;
    fighter.combo++;
    fighter.best = Math.max(fighter.best, fighter.combo);
    fighter.energy = Math.min(limitCharge, fighter.energy + 1);
    const missed = fighter.misses.get(question.word.en);
    if (missed) missed.resolved = true;
    const amount = comboDamage[Math.min(fighter.combo, comboDamage.length) - 1];
    planStrike(match, side, 'attack', amount, now, question.word.en);
    fighter.nextAt = Math.max(fighter.nextAt, fighter.readyAt + 40);
  } else {
    if (timedOut) fighter.timeout++;
    else fighter.wrong++;
    fighter.combo = 0;
    fighter.energy = 0;
    fighter.misses.set(question.word.en, { word: question.word, due: fighter.sequence + 2, resolved: false });
    const healing = Math.min(match.hp - other.hp, healAmount);
    other.hp += healing;
    match.events.push({ type: timedOut ? 'timeout' : 'wrong', side, word: question.word.en, healing, at: now });
  }
}

export function answer(match, side, index, now) {
  const fighter = match.players[side];
  if (match.phase !== 'playing' || match.pausedAt !== null ||
      !fighter?.question || fighter.feedback || !Number.isInteger(index) || index < 0 || index > 3) return false;
  settleDue(match, now);
  if (match.phase !== 'playing' || fighter.feedback) return false;
  resolveAnswer(match, side, index, now);
  return true;
}

export function releaseSuper(match, side, now) {
  const fighter = match.players[side];
  if (match.phase !== 'playing' || match.pausedAt !== null || fighter?.energy !== limitCharge) return false;
  settleDue(match, now);
  if (match.phase !== 'playing' || fighter.energy !== limitCharge) return false;
  fighter.energy = 0;
  planStrike(match, side, 'super', superDamage, now);
  return true;
}

export function step(match, now) {
  if (match.pausedAt !== null || match.phase === 'ended') return;
  if (match.phase === 'countdown') {
    if (now < match.startAt) return;
    match.phase = 'playing';
    match.events.push({ type: 'start' });
  }
  if (match.phase === 'finishing') {
    if (now >= match.resultAt) match.phase = 'ended';
    return;
  }
  settleDue(match, now);
  if (match.phase !== 'playing') return;
  for (const fighter of match.players) {
    if (now >= fighter.nextAt) newQuestion(match, fighter, now);
  }
}

// Inputs can arrive between two animation frames. Settle expired answers and
// landed attacks in time order before allowing a heal or a super to go through.
function settleDue(match, now) {
  if (!match.pending.some(hit => hit.at <= now) && !match.players.some(p => p.endsAt <= now)) return;
  const due = match.pending.filter(hit => hit.at <= now);
  match.players.forEach((p, side) => {
    if (p.endsAt <= now) due.push({ side, timeout: true, at: p.endsAt });
  });
  due.sort((a, b) => a.at - b.at);
  match.pending = match.pending.filter(hit => hit.at > now);
  let finishedAt = Infinity;
  for (const hit of due) {
    // Resolve trades with the exact same timestamp even if both are lethal.
    // A later impact queued before a long frame cannot change an earlier KO.
    if (hit.at > finishedAt) break;
    if (hit.timeout) {
      if (finishedAt !== Infinity) break;
      resolveAnswer(match, hit.side, null, hit.at, true);
      match.players[hit.side].nextAt = now + 760;
      continue;
    }
    const target = match.players[1 - hit.side];
    const before = target.hp;
    const shield = !hit.super && target.shield && before > 0 && before <= hit.amount;
    if (shield || hit.super) target.shield = false;
    target.hp = shield ? 1 : Math.max(0, before - hit.amount);
    const damage = before - target.hp;
    match.players[hit.side].damage += damage;
    if (!target.hp) finishedAt = hit.at;
    match.events.push({ type: shield ? 'shield' : 'hit', side: 1 - hit.side, super: hit.super, combo: hit.combo, damage, at: hit.at });
  }
  if (match.players.some(fighter => fighter.hp === 0)) {
    const [left, right] = match.players;
    match.winner = left.hp === right.hp ? null : left.hp > right.hp ? 0 : 1;
    match.pending = [];
    match.phase = 'finishing';
    match.resultAt = now + 1100;
    match.events.push({ type: 'ko', side: match.winner, at: finishedAt });
  }
}

export function togglePause(match, now) {
  if (!['countdown', 'playing'].includes(match.phase)) return;
  if (match.pausedAt === null) {
    match.pausedAt = now;
    return;
  }
  const delta = now - match.pausedAt;
  match.startAt += delta;
  for (const fighter of match.players) {
    fighter.nextAt += delta;
    fighter.endsAt += delta;
    fighter.readyAt += delta;
  }
  for (const hit of match.pending) hit.at += delta;
  for (const event of match.events) {
    if (event.at !== undefined) event.at += delta;
    if (event.inputAt !== undefined) event.inputAt += delta;
  }
  match.pausedAt = null;
}
