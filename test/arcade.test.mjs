import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heroes, stages, illustrated, closeup } from '../src/art.mjs';
import { atlasRects } from '../src/atlases.mjs';
import { makeCels, sheetsFor, celName } from '../src/sprites.mjs';
import { impactDelay, hitHold, motionLengths, fighterFrame } from '../src/battle-motion.mjs';
import { createArena, queueArenaStrike, sampleArena, landArenaStrike, finishArena } from '../src/arena.mjs';
import { createMatch, answer, step, togglePause, releaseSuper } from '../src/battle.mjs';
import { ReviewTrack, getTimeline, previewTape, rememberMove } from '../src/replay.mjs';
import { BattleStage, measureArena } from '../src/stage.mjs';
import { builtins, defaults, playable } from '../src/words.mjs';

function webpDimensions(key) {
  const bytes = readFileSync(new URL('../assets/' + key + '.webp', import.meta.url));
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', key);
  const format = bytes.toString('ascii', 12, 16);
  if (format === 'VP8X') return { key, width: bytes.readUIntLE(24,3)+1, height: bytes.readUIntLE(27,3)+1 };
  if (format === 'VP8 ') return { key, width: bytes.readUInt16LE(26) & 16383, height: bytes.readUInt16LE(28) & 16383 };
  if (format === 'VP8L') return { key, width: (bytes.readUInt32LE(21) & 16383)+1, height: (bytes.readUInt32LE(21) >>> 14 & 16383)+1 };
  assert.fail('Unsupported asset ' + key);
}

const files = [...Object.keys(atlasRects), ...stages.map(s => s.id),
  'impact','callouts','versus','ultimates',...heroes.map(h => 'p-' + h.id),
  ...new Set(heroes.map(h => closeup(h).sheet))];
const images = Object.fromEntries(files.map(key => [key, webpDimensions(key)]));
const pair = heroes.slice(0,2);
const near = (actual, expected, tolerance = .000001) =>
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected);

test('50 unique characters, 456 distinct source drawings, complete picture deck', () => {
  assert.equal(new Set(heroes.map(h => h.id)).size,50);
  assert.equal(new Set(heroes.map(h => h.name)).size,50);
  const unique = new Set();
  for (const hero of heroes) {
    const cels = makeCels(hero);
    const originals = new Set(Object.values(cels));
    assert.equal(originals.size, hero.featured ? 36 : 8, hero.name);
    for (const cel of originals) {
      assert.ok(sheetsFor(hero).includes(cel.sheet));
      const [x,y,w,h] = cel.box;
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x+w <= images[cel.sheet].width && y+h <= images[cel.sheet].height, hero.id);
      assert.ok(cel.width > 0 && cel.height > 0 && cel.anchor > 0 && cel.anchor < 1);
      unique.add(cel.sheet + ':' + cel.box.join(','));
    }
  }
  assert.equal(unique.size,456);
  let pictures = 0;
  for (const list of builtins) {
    assert.ok(playable(list.words));
    if (!illustrated.has(list.id)) continue;
    for (const { en } of list.words) {
      const art = webpDimensions(list.id + '-' + en.toLowerCase().replaceAll(' ','-'));
      assert.ok(art.width > 0 && art.height > 0);
      pictures++;
    }
  }
  assert.equal(pictures,64);
});

test('every animated cel is reachable and every sampled pose resolves on all 50 fighters', () => {
  for (const hero of heroes) {
    const cels = makeCels(hero);
    const used = new Set();
    const durations = {...motionLengths, enter:560, shuffle:372, idle:2500, win:1090, block:430, down:1100};
    for (const [pose,duration] of Object.entries(durations)) {
      for (let elapsed = 0; elapsed < duration; elapsed += 15) {
        for (const reduced of [false,true]) for (const combo of [1,2,3]) {
          const name = celName({ pose, combo, elapsed }, hero, reduced);
          assert.ok(cels[name], hero.id + ' ' + name);
          used.add(cels[name]);
        }
      }
    }
    assert.equal(used.size, hero.featured ? 36 : 8, hero.id);
  }
});

const create = (settings = {}) => {
  const m = createMatch({ ...defaults, seconds: 0, ...settings }, builtins[0].words, 0, () => .354);
  step(m, 2800);
  return m;
};
function hit(m, side, at) {
  const q = m.players[side].question;
  assert.ok(answer(m,side,q.options.indexOf(q.answer),at));
}

test('a double KO is a draw, a delayed frame resolves the earliest lethal hit first', () => {
  for (const delay of [0,1,28,143]) {
    const m = create();
    for (const p of m.players) { p.hp=99; p.shield=false; }
    hit(m,1,2900); hit(m,0,2900+delay);
    step(m,3800);
    assert.equal(m.phase,'finishing');
    assert.equal(m.winner, delay ? 1 : null);
    assert.deepEqual(m.players.map(p=>p.hp),delay ? [0,99] : [0,0]);
    assert.equal(m.pending.length,0);
    assert.equal(m.events.filter(e=>e.type==='ko').length,1);
  }
});

test('a buffered super survives pause, cannot fire twice or lose the preceding hit', () => {
  const m = create({seconds:5});
  for (const t of [2850,3380,3910]) { step(m,t); hit(m,0,t); }
  assert.ok(releaseSuper(m,0,3920));
  assert.equal(releaseSuper(m,0,3920),false);
  const at = 3910 + impactDelay.attack + hitHold.attack;
  assert.equal(m.events.find(e=>e.type==='super').at,at);
  togglePause(m,3990);
  step(m,9300);
  assert.equal(m.players[1].hp,1530);
  togglePause(m,9390);
  const contact = at + impactDelay.super + 5400;
  step(m,contact-1);
  assert.equal(m.players[1].hp,1315);
  step(m,contact);
  assert.equal(m.players[1].hp,1005);
  assert.equal(m.players[1].shield,false);
  assert.equal(m.players[1].timeout,0);
});

test('the attacker stays planted through impact and the defender resets in a shuffle', () => {
  for (const kind of ['attack','super']) for (const side of [0,1]) {
    const arena = createArena(0,pair), reach = .172;
    const hitAt = 5000 + impactDelay[kind], heavy = kind === 'super';
    const scene = offset => sampleArena(arena,hitAt + offset,reach);
    const base = scene(-900);
    queueArenaStrike(arena,side,kind,5000,reach,1);
    const landing = scene(0);
    landArenaStrike(arena,1-side,hitAt,reach,{heavy,shield:false});
    for (let t = 0; t < (heavy ? 155 : 97); t += 5) near(scene(t)[side].x,landing[side].x);
    assert.notEqual(scene(185)[1-side].x,landing[1-side].x);
    near(scene(300)[1-side].x,scene(468)[1-side].x);
    assert.equal(scene(heavy?707:637)[1-side].pose,'shuffle');
    for (const i of [0,1]) near(scene(1220)[i].x,base[i].x);
  }
});

test('quiet mode holds the impact at the glove or boot with a short, grounded step', () => {
  for (const [w,h] of [[390,435],[844,274],[1280,480],[2560,800]]) {
    const { reach, size } = measureArena(w,h);
    for (const kind of ['attack','super']) for (const side of [0,1]) {
      const arena = createArena(0,pair);
      const heavy = kind === 'super';
      const contact = 5000 + impactDelay[kind];
      const at = t => sampleArena(arena,t,reach,true)[side];
      const rest = at(4500);
      queueArenaStrike(arena,side,kind,5000,reach,3,true);
      const attack = at(contact);
      const point = landArenaStrike(arena,1-side,contact,reach,{heavy,shield:false,reduced:true});
      const cel = makeCels(pair[side])[celName(attack,pair[side],true)];
      const extremity = cel.width * (1 - cel.anchor);
      assert.ok(Math.abs(attack.x-rest.x) * w < size * .26);
      assert.ok(Math.abs(Math.abs(attack.x-point.x) * w / size - extremity) < .075);
      near(at(contact+88).x,attack.x);
      near(at(contact+1200).x,rest.x);
      assert.equal(attack.lift,0);
    }
  }
});

test('finishing blow retains the striking cel before the win and down poses', () => {
  const arena = createArena(0,pair);
  queueArenaStrike(arena,1,'super',3810,.14,3);
  const at = 3810 + impactDelay.super;
  landArenaStrike(arena,0,at,.14,{heavy:true,shield:false});
  finishArena(arena,1,at,.14,false);
  const body = t=>sampleArena(arena,at+t,.14)[1];
  assert.equal(celName(body(47),heroes[1],false),'special-impact');
  assert.equal(celName(body(850),heroes[1],false),'win');
  assert.equal(celName(sampleArena(arena,at+851,.14)[0],heroes[0],false),'down');
  assert.equal(fighterFrame('idle',1290,true,true),'guard-low');
});

test('review omits pauses, keeps input buffering and combines simultaneous moves into one jump', () => {
  const cues = [];
  const origin = 6014;
  rememberMove(cues,{type:'start'},origin,2800);
  rememberMove(cues,{type:'attack',at:origin+3100,side:0,combo:3,word:'example'},origin,3101);
  rememberMove(cues,{type:'attack',at:origin+3105,side:1,combo:1},origin,3106);
  rememberMove(cues,{type:'super',at:origin+3433,inputAt:origin+3130,side:0,combo:3},origin,3130);
  rememberMove(cues,{type:'ko',at:origin+4113,side:0},origin,4117);
  const timeline = getTimeline(cues);
  assert.equal(timeline.events.length,4);
  assert.equal(timeline.actions[2].issued,3130);
  assert.equal(timeline.actions[2].at,3433);
  assert.deepEqual(timeline.chapters.map(c=>c.moves.length),[2,1]);
  assert.equal(timeline.to,5173);
  assert.equal(JSON.stringify(cues).includes('example'),false);
});

test('a super may be interrupted by a lethal hit, but no delayed damage survives the KO', () => {
  const m = create();
  m.players[0].energy=3;
  m.players[0].hp=75;
  m.players[0].shield=false;
  assert.ok(releaseSuper(m,0,3100));
  hit(m,1,3190);
  step(m,3500);
  assert.equal(m.winner,1);
  assert.equal(m.pending.length,0);
  step(m,3900);
  assert.equal(m.players[1].hp,m.hp);
});

test('a late input settles one timeout, resets the streak and gives at most 90 HP', () => {
  const m = create({seconds:5});
  const [p,q] = m.players;
  p.combo=4; p.energy=3; q.hp-=50;
  assert.equal(answer(m,0,0,p.endsAt),false);
  step(m,7800);
  assert.equal(p.timeout,1);
  assert.equal(p.combo,0);
  assert.equal(p.energy,0);
  assert.equal(q.hp,m.hp);
  assert.equal(m.events.filter(e=>e.side===0 && e.type==='timeout').length,1);
});

test('a compact timeline has predictable geometry in wide, portrait and reduced motion modes', () => {
  for (const [w,h] of [[390,435],[844,274],[1280,480],[2560,1016]]) {
    const {reach,ground,size} = measureArena(w,h);
    assert.ok(ground<h && ground>size);
    const arena = createArena(0,pair);
    queueArenaStrike(arena,0,'attack',3030,reach,3);
    queueArenaStrike(arena,1,'super',3090,reach,3);
    for (let t=2800; t<=4650; t+=7) {
      for (const reduced of [false,true]) {
        const [left,right] = sampleArena(arena,t,reach,reduced);
        assert.ok(left.x >= 0 && right.x < 1 && left.x < right.x);
        assert.ok(Number.isFinite(left.lift + right.lift));
        if(reduced) assert.deepEqual([left.lift,right.lift],[0,0]);
      }
    }
  }
});

// Check numerical validity and source bounds at the actual renderer boundary.
// The browser pass is still required to judge the artwork and perceived timing.
function canvasProbe(width = 1280, height = 505) {
  const gradient = () => ({ addColorStop(value) { assert.ok(value >= 0 && value <= 1); } });
  const painted = [];
  const stack = [];
  const ctx = {
    globalAlpha:1, createRadialGradient: gradient, createLinearGradient: gradient,
    save() { stack.push(this.globalAlpha); },
    restore() { assert.ok(stack.length); this.globalAlpha=stack.pop(); },
    drawImage(img,...rect) {
      assert.ok(img);
      assert.ok(rect.every(Number.isFinite));
      assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1);
      if (rect.length === 8) {
        const [x,y,w,h] = rect;
        assert.ok(x>=0 && y>=0 && w>0 && h>0 && x+w<=img.width+.001 && y+h<=img.height+.001, img.key + ' ' + rect.slice(0,4).join());
      }
      painted.push([img.key,...rect]);
    }
  };
  const functions = ['scale','rotate','translate','moveTo','lineTo','arc','ellipse','rect','fillRect','transform','setTransform'];
  for (const op of functions) ctx[op]=(...args)=>{ if (!args.every(Number.isFinite)) assert.fail(op + ' ' + args); };
  for (const op of ['beginPath','closePath','fill','stroke','clip','strokeText','fillText']) ctx[op]=()=>{};
  return { getContext:()=>ctx, clientWidth:width,clientHeight:height, painted, stack };
}
test('50 different face strips, no out-of-bounds crops in preview, reversible seek, resize and low motion', t => {
  const before = globalThis.window;
  globalThis.window = {devicePixelRatio:2};
  t.after(()=>{ if (before === undefined) delete globalThis.window; else globalThis.window=before; });
  const ids = new Set();
  for (let i=0; i<heroes.length; i++) {
    const h = heroes[i];
    const face = closeup(h);
    const canvas = canvasProbe();
    ids.add(face.sheet + ' ' + face.top);
    const side = i%2;
    const match = [heroes[0],heroes[1]];
    match[side]=h;
    const sound = [];
    const stage = new BattleStage(canvas,match,stages[i%3].id,images,kind=>sound.push(kind));
    const timeline = getTimeline(previewTape(side),true);
    const run = new ReviewTrack(stage,timeline,false);
    run.sample(3300);
    run.sample(3800);
    assert.ok(canvas.painted.some(([sheet])=>sheet===face.sheet),h.id);
    assert.ok(sound.includes('super'));
    run.sample(4190);
    run.sample(4320);
    run.sample(4400);
    canvas.painted.length=0;
    run.sample(4444);
    assert.ok(sound.includes('super-hit'));
    const contact = canvas.painted.slice();
    run.sample(4560); run.sample(4730); run.sample(4880); run.sample(5300);
    const count=sound.length;
    run.sample(4210,true);
    canvas.painted.length=0;
    run.sample(4444,true);
    assert.equal(sound.length,count);
    assert.deepEqual(canvas.painted,contact);
    canvas.clientWidth=390; canvas.clientHeight=341;
    run.sample(4499,true);
    assert.equal(stage.layout.w,390);
    run.reduced=true; run.sample(4040,true); run.sample(4555,true);
    assert.equal(canvas.stack.length,0);
    assert.equal(sound.length,count);
  }
  assert.equal(ids.size,50);
});

test('the real battle stage handles overlapping supers, heal, shield, KO and down together', t => {
  const before = globalThis.window;
  globalThis.window = {devicePixelRatio:1};
  t.after(()=>{ if (before === undefined) delete globalThis.window; else globalThis.window=before; });
  const canvas = canvasProbe(844,285);
  const stage = new BattleStage(canvas,pair,'tunnel',images,()=>{});
  const draw = at => stage.draw(at,[{energy:3},{energy:1}],false);
  for (const ms of [40,230,2118,2760,3040]) draw(ms);
  stage.cue({type:'attack',side:1,combo:1},3510,false);
  draw(3710);
  stage.cue({type:'shield',side:0,combo:1},3798,false);
  draw(3880);
  stage.cue({type:'wrong',side:1,healing:90},3990,false);
  draw(4050);
  for(const i of [0,1]) stage.cue({type:'super',side:i,combo:3},4800,false);
  draw(4980);
  for(const i of [0,1]) stage.cue({type:'hit',side:i,combo:3,super:true,damage:310},5480,false);
  stage.cue({type:'ko',side:null},5480,false);
  for (const ms of [5480,5550,5620,5700,6100,6500]) draw(ms);
  assert.equal(canvas.stack.length,0);
  assert.ok(canvas.painted.some(row=>row[0]==='callouts'));
  assert.ok(canvas.painted.some(row=>row[0]==='ultimates'));
  assert.ok(stage.arena.fighters.every(f=>f.finish.kind==='down'));
});

test('incoming input cannot use an expired gauge or arrive after a lethal attack', () => {
  const expired = create({ seconds: 5 });
  expired.players[0].energy=3;
  assert.equal(releaseSuper(expired,0,7801),false);
  assert.equal(expired.players[0].timeout,1);
  assert.equal(expired.players[0].energy,0);
  assert.equal(expired.pending.length,0);
  const lethal = create();
  lethal.players[1].hp=47;
  lethal.players[1].shield=false;
  hit(lethal,0,3100);
  const q = lethal.players[1].question;
  assert.equal(answer(lethal,1,q.options.indexOf(q.answer),3101+impactDelay.attack),false);
  assert.equal(lethal.winner,0);
  assert.equal(lethal.players[1].correct,0);
});

test('timed out questions and landed hits resolve in clock order across a long frame', () => {
  const m = create({ seconds:5 });
  const [p,q] = m.players;
  p.hp=34;
  p.shield=false;
  hit(m,1,7500);
  step(m,8010);
  assert.equal(m.phase,'finishing');
  assert.equal(p.timeout,0);
  assert.equal(m.winner,1);
  assert.equal(q.hp,m.hp);
  const other = create({ seconds:5 });
  other.players[1].hp-=140;
  hit(other,1,7600);
  step(other,8000);
  assert.deepEqual(other.events.slice(-2).map(e=>e.type),['timeout','hit']);
  assert.equal(other.players[1].hp,other.hp-50);
});

test('custom synonyms never create two correct Chinese-to-English choices', () => {
  const words = ['large 大','big 大','huge 大','low 低','quiet 安静','tall 高'].map(row=>{
    const [en,zh]=row.split(' ');return {en,zh};
  });
  for (let k=0; k<25;k++) {
    const m=createMatch({...defaults,mode:'zh'}, words, 0, ()=>k/25);
    step(m,2800);
    for (const {question:q} of m.players) {
      assert.equal(q.options.length,4);
      assert.equal(words.filter(w=>w.zh===q.prompt&&q.options.includes(w.en)).length,1);
    }
  }
});
