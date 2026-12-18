import { impactDelay, hitHold, motionLengths, strikeSteps, attackVariant } from './battle-motion.mjs';

const facing = [1, -1];
const recoilScale = reduced => reduced ? .22 : 1;

function arenaEase(value) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

export function createArena(at, heroes) {
  return {
    at,
    fighters: heroes.map(hero => ({ hero, strikes: [], recoil: null, finish: null }))
  };
}

export function queueArenaStrike(arena, side, kind, at, reach = .12, combo = 1, reduced = false) {
  const fighter = arena.fighters[side];
  const contact = at + impactDelay[kind];
  const strikes = fighter.strikes.filter(strike => at < strike.end);
  const blocking = strikes.find(strike => strike.contact <= contact && at <= strike.contact + hitHold[strike.kind]);
  const switchAt = blocking ? blocking.contact + hitHold[blocking.kind] : at;
  const carry = sampleArena(arena, switchAt, reach, reduced)[side].advance;
  strikes.push({ kind, at, contact, end: at + motionLengths[kind], carry, combo });
  strikes.sort((a, b) => a.contact - b.contact);
  fighter.strikes = strikes;
}

function currentArenaStrike(fighter, now) {
  const started = fighter.strikes.filter(strike => strike.at <= now && now < strike.end);
  return started.find(strike => now <= strike.contact + hitHold[strike.kind]) ?? started.at(-1);
}

function arenaBody(fighter, now, side, startedAt, reach, reduced) {
  const direction = facing[side];
  const entryStart = startedAt + 160 + side * 100;
  const entryT = now - entryStart;
  const entry = reduced ? 1 : .54 * arenaEase((entryT - 65) / 155) + .46 * arenaEase((entryT - 248) / 196);
  // Quiet mode starts within striking distance. Shorten the step without
  // leaving empty space between the glove, the impact and the defender.
  const separation = reduced ? reach * .686 : Math.max(.158, Math.min(.22, reach * 1.04));
  const stance = .5 - direction * separation;
  const base = stance - direction * .115 * (1 - entry);
  const strike = currentArenaStrike(fighter, now);
  const recoil = fighter.recoil;
  let push = 0;
  let lift = !reduced && entryT < 445 ? .04 * Math.sin(Math.PI * arenaEase((entryT - 85) / 155)) : 0;
  let close = 0;
  let carry = 0;
  let foot = '';
  let pose = !reduced && now < entryStart + 560 ? 'enter' : 'idle';
  let at = entryStart;

  if (strike && !fighter.finish) {
    const { kind, contact } = strike;
    const heavy = kind === 'super';
    const release = contact + hitHold[kind];
    const t = now - strike.at;
    const { lift: stepAt, drive, plant, takeoff } = strikeSteps[kind];
    const flying = heavy && fighter.hero.style === 'kick';
    const rising = !heavy && attackVariant(strike.combo) === 2;
    const launch = flying || rising ? 1 - Math.pow(1 - Math.min(1, Math.max(0, (t - takeoff) / (impactDelay[kind] - takeoff))), 2) : 0;
    const stride = arenaEase((t - stepAt) / (drive - stepAt)) * .12 + arenaEase((t - drive) / (plant - drive)) * .88;
    const approach = flying ? stride * .66 + launch * .34 : stride;
    const retreat = arenaEase((now - contact - (heavy ? 163 : 98)) / (heavy ? 190 : 129));
    close = approach * (1 - retreat);
    carry = strike.carry * (1 - retreat);
    push -= Math.sin(Math.PI * Math.min(1, t / drive)) * (heavy ? .016 : .011);
    if (t >= drive && t < plant) foot = 'push';
    if (t >= plant && t < impactDelay[kind] && !(flying && t >= takeoff)) foot = 'plant';
    const flight = Math.sin(Math.PI * arenaEase((t - drive) / (plant - drive)));
    lift = launch * (flying ? .172 : .044) * (1 - arenaEase((now - release) / (heavy ? 230 : 108)))
      + flight * .039 + .035 * Math.sin(Math.PI * retreat);
    if (heavy && fighter.hero.style === 'slam') lift += Math.sin(Math.PI * stride) * .102;
    pose = kind;
    at = strike.at;
    // Pin the planted foot at impact. The opponent's knockback must not
    // tow the attacker across the floor while the contact pose is held.
    if (strike.lockX !== undefined && now > contact && strike.lockReduced === reduced) {
      carry = (strike.lockX - base) * direction * (1 - retreat);
      close = 0;
    }
  }

  if (recoil && now >= recoil.at) {
    const age = now - recoil.at;
    const hold = recoil.heavy ? 55 : 34;
    const travel = arenaEase((age - hold) / (recoil.heavy ? 150 : 112));
    const step = age - (recoil.shield ? 355 : recoil.heavy ? 611 : 530);
    const settle = 1 - (.6 * arenaEase((step - 48) / 142) + .4 * arenaEase((step - 183) / 110));
    push -= recoil.from * (1 - travel) + recoil.distance * travel * (fighter.finish ? 1 : settle);
    if (!fighter.finish && (!strike || age < 105 && strike.contact > now && close < .4) && age < motionLengths.hurt) {
      pose = recoil.shield ? 'block' : 'hurt';
      at = recoil.at;
      foot = '';
    } else if (!fighter.finish && !strike && step >= 0 && step < 370 && !reduced) {
      pose = 'shuffle';
      at = now - step;
      lift += Math.sin(Math.PI * arenaEase((step - 41) / 134)) * .019;
    }
    if (!strike && !recoil.shield) lift += Math.sin(Math.PI * Math.min(1, Math.max(0, (age - hold) / 225))) * (recoil.heavy ? .14 : .043);
  }

  if (fighter.finish) {
    pose = fighter.finish.kind;
    at = fighter.finish.at;
    close = carry = 0;
    push += (pose === 'down' ? -.08 : .03) * arenaEase((now - at) / 290);
  }

  return { x: base, push, close, carry, lift, pose, foot, elapsed: Math.max(0, now - at), finish: fighter.finish,
    combo: strike?.combo ?? 0, heavy: recoil?.heavy, age: recoil ? now - recoil.at : Infinity };
}

export function sampleArena(arena, now, reach, reduced = false) {
  const [left, right] = arena.fighters.map((fighter, side) => arenaBody(fighter, now, side, arena.at, reach, reduced));
  // When fists meet, the contact point is halfway between the two bodies.
  const trade = Math.min(left.close, right.close);
  const rising = !reduced && [left, right].some(b => b.pose === 'attack' && attackVariant(b.combo) === 2);
  const targetGap = reach * ((left.pose === 'super' || right.pose === 'super' ? .93 : rising ? .645 : 1) + trade * .5);
  const motionScale = recoilScale(reduced);
  const edge = Math.min(.205, Math.max(.122, reach * .812));
  left.x = Math.max(edge, left.x + left.push * motionScale + left.carry);
  right.x = Math.min(1 - edge, right.x - right.push * motionScale - right.carry);
  const distance = Math.max(0, right.x - left.x - targetGap) / Math.max(1, left.close + right.close) * (reduced ? .68 : 1);
  left.x += left.close * distance;
  right.x -= right.close * distance;
  left.advance = left.carry + left.close * distance;
  right.advance = right.carry + right.close * distance;
  for (const body of [left, right]) {
    if (!body.finish) continue;
    const land = arenaEase((body.elapsed - (body.pose === 'down' ? 65 : 119)) / (body.pose === 'down' ? 276 : 182));
    body.x = body.finish.x + (body.x - body.finish.x) * land;
    body.lift = body.finish.lift * (1 - land) + Math.sin(Math.PI * land) * (body.pose === 'down' ? .148 : .045);
    body.x = Math.max(edge, Math.min(1 - edge, body.x));
  }
  const gap = (targetGap * .84 - (right.x - left.x)) / 2;
  if (gap > 0) {
    left.x -= gap;
    right.x += gap;
  }
  if (reduced) left.lift = right.lift = 0;
  return [left, right];
}

export function landArenaStrike(arena, defender, at, reach, { heavy, shield, reduced }) {
  const frame = sampleArena(arena, at, reach, reduced);
  const target = frame[defender];
  const attacker = frame[1 - defender];
  const strike = arena.fighters[1 - defender].strikes.find(s => Math.abs(s.contact - at) < .001);
  if (strike) {
    strike.lockX = attacker.x - facing[1 - defender] * attacker.push * recoilScale(reduced);
    strike.lockReduced = !!reduced;
  }
  const fighter = arena.fighters[defender];
  fighter.recoil = { at, heavy, shield, from: Math.max(0, -target.push), distance: shield ? .035 : heavy ? .153 : .09 };
  const style = arena.fighters[1 - defender].hero.style;
  const height = style === 'kick' ? .47 : style === 'slam' ? .60 : heavy ? .32 : .40;
  const mix = target.close > .72 ? .5 : reduced ? (heavy ? .159 : .257) : heavy ? .046 : .134;
  return { x: target.x + (attacker.x - target.x) * mix, y: Math.max(.2, height - attacker.lift * .64) };
}

export function finishArena(arena, winner, at, reach, reduced) {
  const frame = sampleArena(arena, at, reach, reduced);
  arena.fighters.forEach((fighter, side) => {
    const { x, lift, pose, elapsed, combo } = frame[side];
    fighter.finish = { kind: side === winner ? 'win' : 'down', at, x, lift, elapsed, combo,
      striking: pose === 'attack' || pose === 'super' ? pose : null };
  });
}
