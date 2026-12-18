import { createArena, sampleArena, queueArenaStrike, landArenaStrike, finishArena } from './arena.mjs';
import { closeup } from './art.mjs';
import { impactDelay, strikeSteps, attackVariant } from './battle-motion.mjs';
import { makeCels, celName, loadPaintings, paintCel, sheetsFor, entranceSheets } from './sprites.mjs';
import { atmosphere, blowTrail, chargeArt, cutIn, detonate, shockwave, focusLines, floorBurst, inkText, light, auraFor, clamp, easeOut, tau } from './battle-effects.mjs';

const dirFor = side => side ? -1 : 1;
const dim = (x, min, max) => Math.min(max, Math.max(min, x));
const bell = (age, length) => age < 0 ? 0 : 1 - clamp(age / length);
const flip = (ctx, side) => ctx.scale(dirFor(side), 1);

export function preloadStage(heroes, stage, onReady) {
  // The walk-in and idle cycles need no contact or recovery frames. Keep
  // both phases on the same image table so the first hit uses the full art.
  const first = new Set([stage, ...heroes.flatMap(entranceSheets), 'callouts',
    ...heroes.map(hero => closeup(hero).sheet)]);
  const later = ['impact', ...heroes.flatMap(sheetsFor).filter(name => !first.has(name))];
  if (heroes.some(hero => hero.featured)) later.push('ultimates');
  const start = loadPaintings(first, onReady);
  const finish = loadPaintings(later, onReady, start.images, 'low');
  return { files: [...new Set([...first, ...later])].map(key => key + '.webp'),
    images: start.images, opening: start.ready, total: start.total + finish.total,
    ready: Promise.all([start.ready, finish.ready]) };
}

export function measureArena(w, h) {
  const size = Math.min(w * .325, h * .641);
  return { w, h, size, ground: h * .898, reach: .809 * size / w };
}

// A canvas owns only a match. No extra raf, event listeners, random clocks or
// global drawing state survive a rematch.
export class BattleStage {
  constructor(canvas, heroes, stage, images, onSound) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.images = images;
    this.stage = stage;
    this.heroes = heroes;
    this.actors = heroes.map(hero => ({ hero, cels: makeCels(hero), aura: auraFor(hero) }));
    this.onSound = onSound;
    this.reset();
    this.resize();
  }
  reset() {
    this.arena = createArena(0, this.heroes);
    this.events = [];
    this.sounds = [];
    this.ko = Infinity;
    this.waited = 0;
  }
  silenceThrough(at) {
    this.sounds = this.sounds.filter(sound => sound.at > at);
  }
  resize() {
    const { canvas } = this;
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    const scale = Math.min(window.devicePixelRatio || 1, 2, 2130 / w, 1250 / h);
    if (this.layout?.w === w && this.layout?.h === h && scale === this.scale) return false;
    this.layout = measureArena(w, h);
    this.scale = scale;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    this.ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    this.ctx.imageSmoothingQuality = 'medium';
    return true;
  }
  cue(event, at, reduced) {
    const { arena, layout, actors } = this;
    const { type, side, combo, damage, healing } = event;
    const { reach } = layout;
    if (type === 'attack' || type === 'super') {
      const heavy = type === 'super';
      queueArenaStrike(arena, side, type, at, reach, combo, reduced);
      const phase = strikeSteps[type];
      const reveal = { type, side, at, heavy, combo, aura: actors[side].aura };
      this.events.push(reveal);
      this.sounds.push({ at, type, side }, { at: at + phase.drive, type: 'step', side },
        { at: at + phase.plant, type: 'plant', side });
      for (const [step, offset, strength] of [[phase.drive, -.34, .84], [phase.plant, .29, .73], [impactDelay[type] + (heavy ? 346 : 216), 0, heavy ? 1.09 : .58]]) {
        this.events.push({ type: 'dust', at: at + step, side, offset, strength });
      }
    } else if (type === 'hit' || type === 'shield') {
      const attacker = 1 - side;
      const shield = type === 'shield', heavy = !!event.super;
      const frame = sampleArena(arena, at, reach, reduced);
      const point = landArenaStrike(arena, side, at, reach, { heavy, shield, reduced });
      const other = this.events.find(e => e.type === 'burst' && Math.abs(e.at - at) < 44 && e.side !== side);
      if (other) other.trade = true;
      this.events.push({ type: 'burst', at, side, heavy, shield, combo, dir: dirFor(attacker),
        aura: actors[attacker].aura, x: point.x, damage, lift: frame[attacker].lift,
        victimX: frame[side].x, variant: attackVariant(combo), trade: !!other });
      this.sounds.push({ at, side: attacker, type: shield ? 'shield' : heavy ? 'super-hit' : 'hit', combo });
    } else if (type === 'ko') {
      finishArena(arena, side, at, reach, reduced);
      this.ko = at;
      this.sounds = this.sounds.filter(s => s.at <= at);
      this.sounds.push({ at: at + 144, type: 'ko', side: side ?? 0 });
    } else if (type === 'wrong' || type === 'timeout') {
      if (healing > 0) this.events.push({ type: 'heal', side: 1 - side, at, healing });
      this.sounds.push({ at, type, side });
    } else if (type === 'start') this.onSound('start');
  }
  draw(ms, players, reduced, waiting = false) {
    this.resize();
    const { ctx, layout, images, stage, actors } = this;
    const { w, h, size, reach, ground } = layout;
    const events = this.events = this.events.filter(e => ms - e.at < 1280);
    this.sounds = this.sounds.filter(s => {
      if (s.at > ms) return true;
      if (ms - s.at < 240) this.onSound(s.type, actors[s.side].hero, s.side, s.combo);
      return false;
    });
    const bodies = sampleArena(this.arena, ms, reach, reduced);
    const ambient = ms + this.waited;
    for (const body of bodies) if (body.pose === 'idle') body.elapsed += this.waited;
    const bursts = events.filter(e => e.type === 'burst' && ms >= e.at);
    const focus = bursts.at(-1);
    const supers = events.filter(e => e.heavy && e.type === 'super' && ms >= e.at && ms < e.at + 964 && this.ko > ms);
    const cuts = supers.filter(e => ms < e.at + 492);
    const lastCharge = supers.at(-1);
    const koAge = ms - this.ko;
    const hitAge = focus ? ms - focus.at : Infinity;
    const shock = reduced || !focus ? 0 : bell(hitAge, focus.heavy ? 350 : 196) * (focus.heavy ? 1 : focus.variant === 2 ? .62 : .4);
    const buildup = lastCharge ? clamp((ms - lastCharge.at) / 125) * clamp((lastCharge.at + 921 - ms) / 266) : 0;
    const zoom = reduced ? 0 : shock * .082 + buildup * .067 + (koAge >= 0 ? bell(koAge, 520) * .044 : 0);
    const target = focus && shock ? focus.x : .5;
    const dx = Math.cos(ms * .085) * shock * h * .02;
    const dy = Math.sin(ms * .117) * shock * h * .009;
    const shake = x => dx - zoom * w * dim(x, .304, .696);
    ctx.save();
    ctx.translate(shake(target) * .56, (dy - zoom * h * .486) * .56);
    ctx.scale(1 + zoom * .56, 1 + zoom * .56);
    const art = images[stage];
    const ratio = art.width / art.height;
    const bgW = Math.max(w, h * ratio), bgH = Math.max(h, w / ratio);
    // Crop the skyline, never the feet. Tall phones retain the whole platform.
    const offsetY = (h - bgH) * .833;
    ctx.drawImage(art, (w - bgW) / 2, offsetY, bgW, bgH);
    if (!reduced) atmosphere(ctx, stage, w, h, ambient, false);
    const veil = ctx.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, '#08091c98'); veil.addColorStop(.262, '#11102706');
    veil.addColorStop(.66, '#14102512'); veil.addColorStop(1, '#0303184c');
    ctx.fillStyle = veil; ctx.fillRect(0, 0, w, h);
    if (buildup || shock) {
      ctx.fillStyle = 'rgba(4,5,28,' + (reduced ? .09 : .54 * buildup + .21 * shock) + ')';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(shake(target), dy - zoom * h * .486);
    ctx.scale(1 + zoom, 1 + zoom);
    if (!reduced && (shock > .19 || buildup > .39)) {
      const aura = lastCharge?.aura ?? focus.aura;
      focusLines(ctx, w, h, target * w, ground - size * .59, Math.min(1, shock + buildup * .67), ms, aura.colors);
    }
    for (let i = 0; i < 2; i++) {
      const body = bodies[i];
      const x = w * body.x;
      const s = size * (1 - body.lift * 1.44);
      ctx.save();
      const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      shadow.addColorStop(0, '#000015ea'); shadow.addColorStop(.65, '#02051ca9'); shadow.addColorStop(1, '#02051c00');
      ctx.translate(x, ground + 1); ctx.scale(s * .646, s * .086);
      ctx.fillStyle = shadow; ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      if (!reduced && this.ko > ms) {
        const isCharged = players[i].energy === 3;
        const power = supers.some(e => e.side === i) ? .99 : isCharged ? .5 : 0;
        if (power) chargeArt(ctx, x, ground, size, ms + i * 364, actors[i].aura, power, dirFor(i));
      }
    }
    if (!reduced) {
      for (const e of events) {
        if (e.type !== 'dust' || ms < e.at || ms - e.at > 345 || e.at > this.ko) continue;
        const a = actors[e.side];
        if (e.x === undefined) e.x = sampleArena(this.arena, e.at, reach)[e.side].x;
        const d = dirFor(e.side);
        floorBurst(ctx, w * e.x + size * d * e.offset, ground, size, d, ms - e.at, a.aura, e.strength);
      }
      for (let i = 0; i < 2; i++) this.ghosts(i, bodies[i], ms);
    }
    const front = b => b.close + (b.pose === 'attack' || b.pose === 'super' || b.pose === 'win' ? 1 : 0);
    const order = front(bodies[0]) > front(bodies[1]) ? [1, 0] : [0, 1];
    if (!reduced) {
      for (const side of order) {
        const body = bodies[side];
        if (!['attack', 'super'].includes(body.pose)) continue;
        const age = body.elapsed - impactDelay[body.pose];
        const variant = attackVariant(body.combo);
        const heavy = body.pose === 'super';
        const aura = actors[side].aura;
        const p = this.point(body.x, body.lift, aura, heavy, variant, dirFor(side));
        blowTrail(ctx, p, dirFor(side), size, age, aura, heavy, variant);
      }
      for (const e of bursts) {
        const { y } = this.point(e.x, e.lift, e.aura, e.heavy, e.variant, e.dir);
        if (!e.trade || e.side === 0) shockwave(ctx, images.impact, e, ms - e.at, e.x * w, y, size, ground);
      }
    }
    for (const side of order) this.paintFighter(side, bodies[side], ambient, reduced);
    for (const e of bursts) {
      const x = e.x * w;
      const { y } = this.point(e.x, e.lift, e.aura, e.heavy, e.variant, e.dir);
      if (!e.trade || e.side === 0) detonate(ctx, images.impact, e, ms - e.at, x, y, size, reduced);
    }
    if (!reduced) atmosphere(ctx, stage, w, h, ambient, true);
    ctx.restore();

    for (const e of events) {
      if (e.type === 'burst' || e.type === 'heal') this.numbers(e, ms, bodies, reduced);
    }
    for (const e of cuts) {
      cutIn(ctx, images, actors[e.side].hero, e.side, e.aura, w, h, ms - e.at, cuts.length > 1, reduced);
    }
    if (!waiting && (ms < 3250 || koAge >= 0)) this.callout(ms, koAge, reduced);
  }
  point(x, lift, aura, heavy, variant, dir) {
    const { w, h, ground, size } = this.layout;
    const sweeping = !heavy && variant === 1;
    const y = heavy ? aura.style === 'slam' ? .165 : aura.style === 'sweep' ? .286 : aura.style === 'kick' ? .357 : .632
      : sweeping ? (aura.style === 'kick' ? .204 : .487) : variant === 2 ? .755 : .66;
    return { x: x * w + size * dir * (heavy ? .708 : .654), y: ground - lift * h - size * y };
  }
  ghosts(side, body, ms) {
    if (body.pose !== 'super' && body.pose !== 'attack') return;
    const heavy = body.pose === 'super';
    const age = body.elapsed;
    if (age < strikeSteps[body.pose].drive + 15 || age > impactDelay[body.pose] + 84) return;
    const { ctx, layout: { w, h, reach, size, ground } } = this;
    const { hero, cels } = this.actors[side];
    for (let i = heavy ? 3 : 2; i > 0; i--) {
      const prev = sampleArena(this.arena, ms - i * 32, reach)[side];
      if (Math.abs(prev.x - body.x) < .017) continue;
      ctx.save();
      ctx.globalAlpha = (heavy ? .33 : .228) / i;
      ctx.translate(prev.x * w, ground - prev.lift * h);
      flip(ctx, side);
      paintCel(ctx, this.images, cels[celName(prev, hero, false)], size);
      ctx.restore();
    }
  }
  paintFighter(side, body, ms, reduced) {
    const { ctx, layout: { w, h, ground, size } } = this;
    const { hero, cels } = this.actors[side];
    const name = celName(body, hero, reduced);
    const idle = body.pose === 'idle';
    const beat = reduced || !idle ? 0 : Math.sin(ms * (side ? .0097 : .00835) + side);
    const x = w * body.x;
    const y = ground - h * body.lift;
    const cel = cels[name];
    ctx.save();
    ctx.translate(x, y);
    flip(ctx, side);
    // A very small breathing shift between the keyed guard poses, anchored
    // at the sole. The limb movement itself comes from distinct painted cels.
    ctx.transform(1, 0, beat * .0095, 1 + beat * .011, 0, 0);
    if (body.lift < .06) {
      ctx.save();
      ctx.translate(0, size * .012);
      ctx.scale(1,-.35);
      ctx.globalAlpha = .146 * (1 - body.lift / .06);
      paintCel(ctx, this.images, cel, size);
      ctx.restore();
    }
    paintCel(ctx, this.images, cel, size);
    if (body.age < 78 && !reduced) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = .74 * bell(body.age,78);
      paintCel(ctx, this.images, cel, size);
    }
    ctx.restore();
    if (body.pose === 'block') light(ctx, x + dirFor(side) * size * .21, y - size * .61, size * .416, '#71dfff', .49);
  }
  numbers(e, ms, bodies, reduced) {
    const t = (ms - e.at) / (e.heavy ? 781 : 636);
    if (t < 0 || t >= 1 || ms - this.ko > 249) return;
    const { ctx, layout: { w, h, ground, size } } = this;
    const healing = e.type === 'heal';
    const value = healing ? '+' + e.healing : e.shield ? '破盾' : '−' + e.damage;
    const color = healing ? '#80ffc3' : e.shield ? '#52efff' : e.heavy ? '#ff8621' : '#fff19b';
    const anchor = e.victimX ?? bodies[e.side].x;
    const x = dim(anchor * w - dirFor(e.side) * size * (e.trade ? .94 : .628), .117*w, .883*w);
    const y = Math.max(h * .295, ground - size * (.78 + (reduced ? 0 : easeOut(t) * .19)));
    const pop = reduced ? 1 : 1 + .231 * Math.sin(Math.PI * clamp(t * 3.8));
    ctx.save();
    ctx.globalAlpha = clamp((1 - t) * 3);
    inkText(ctx, value, x, y, Math.max(20, size * (e.heavy ? .197 : .159)) * pop, color, w * .172, -.087);
    ctx.restore();
  }
  callout(ms, koAge, reduced) {
    const { ctx, images, layout: { w, h } } = this;
    const t = koAge >= 0 ? koAge - 123 : ms - 2750;
    const y = h * .49;
    ctx.save();
    if (koAge >= 0 || t >= 0) {
      if (t >= 0) {
        const intro = reduced ? 1 : easeOut(t / 164);
        const width = Math.min(w * .56, h * (koAge >= 0 ? .81 : .636)) * (1.58 - intro * .58);
        ctx.globalAlpha = Math.min(intro + .48, koAge >= 0 ? 1 : clamp((497 - t) / 161));
        ctx.drawImage(images.callouts, ...(koAge >= 0 ? [627,50,627,552] : [0,679,624,514]),
          w / 2 - width / 2, y - width * .4, width, width * .8);
      }
    } else {
      const index = Math.floor(ms / 917);
      const f = reduced ? .4 : ms / 917 - index;
      const r = Math.min(h * .175, w * .12);
      ctx.globalAlpha = .85 + .15 * Math.sin(f * Math.PI);
      ctx.fillStyle = '#090919bb';
      ctx.beginPath(); ctx.arc(w / 2,y,r,0,tau); ctx.fill();
      ctx.strokeStyle = '#ffda19';
      ctx.lineWidth = r * .06;
      ctx.beginPath(); ctx.arc(w / 2,y,r * 1.11,-tau / 4,tau * (.75 - f)); ctx.stroke();
      inkText(ctx, String(3 - index), w / 2, y + r * .01, r * (1.47 + bell(f,.2) * .54), '#fff9d6', r * 1.76, -.073);
    }
    ctx.restore();
  }
}
