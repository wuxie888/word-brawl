import { impactDelay, attackVariant } from './battle-motion.mjs';
import { BattleStage } from './stage.mjs';
import { superDamage } from './battle.mjs';

const strike = e => e.type === 'attack' || e.type === 'super';
const showTime = t => {
  const secs = Math.max(0, Math.floor(t / 1000));
  return Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
};

// Only the current match is kept. The record contains combat cues in match
// time, never a screen capture, user name, word list or wall-clock timestamp.
export function rememberMove(log, event, origin, elapsed) {
  if (event.type === 'start') return;
  const { type, side, combo, damage, healing, at, inputAt } = event;
  const clock = at === undefined ? elapsed : at - origin;
  log.push({ type, side, combo, damage, healing, super: event.super,
    at: clock, issued: inputAt === undefined ? clock : inputAt - origin });
}

export function previewTape(side) {
  const at = 3720;
  const contact = at + impactDelay.super;
  return [
    { type: 'super', side, combo: 3, at, issued: at },
    { type: 'hit', side: 1 - side, super: true, combo: 3, damage: superDamage, at: contact, issued: contact }
  ];
}

export function getTimeline(log, preview = false) {
  const events = [...log].sort((a,b) => a.issued - b.issued);
  const end = events.find(e => e.type === 'ko')?.at ?? events.at(-1).at;
  const actions = events.filter(e => strike(e) && e.at <= end).sort((a,b) => a.at - b.at);
  const from = Math.max(2800, actions[0].at - (preview ? 420 : 540));
  const to = end + (preview ? 1280 : 1060);
  const chapters = [];
  for (const action of actions) {
    const last = chapters.at(-1);
    if (last && action.at - last.at < 117) last.moves.push(action);
    else chapters.push({ at: action.at, moves: [action], jump: Math.max(from, action.at - 94) });
  }
  return { events, actions, chapters, from, to, preview };
}

export class ReviewTrack {
  constructor(stage, timeline, reduced) {
    this.stage = stage;
    this.timeline = timeline;
    this.reduced = reduced;
    this.rewind();
  }
  rewind() {
    this.stage.reset();
    this.index = 0;
    this.energy = [{ energy: 0 },{ energy: 0 }];
    this.last = -Infinity;
    if (this.timeline.preview) this.energy[this.timeline.actions[0].side].energy = 3;
  }
  sample(ms, seek = false) {
    if (ms < this.last) this.rewind();
    const { stage, timeline: { events } } = this;
    if (stage.resize()) this.rewind();
    while (this.index < events.length && events[this.index].issued <= ms) {
      const e = events[this.index++];
      if (e.type === 'attack') this.energy[e.side].energy = Math.min(3, this.energy[e.side].energy + 1);
      else if (['super', 'wrong', 'timeout'].includes(e.type)) this.energy[e.side].energy = 0;
      stage.cue(e, e.at, this.reduced);
    }
    if (seek) stage.silenceThrough(ms);
    stage.draw(ms, this.energy, this.reduced);
    this.last = ms;
  }
}

function moveName(hero, event) {
  if (event.type === 'super') return hero.move;
  const variant = attackVariant(event.combo);
  if (hero.style === 'kick') return ['高踢','扫腿','飞膝'][variant];
  return ['直拳','摆拳','上挑'][variant];
}

export function openReview({ pair, arena, images, moves, preview, reduced, onSound, onExit }) {
  const timeline = getTimeline(moves, preview);
  const { from, to, actions, chapters } = timeline;
  const el = document.createElement('dialog');
  el.className = 'review-studio';
  el.setAttribute('aria-label', preview ? '大招预览' : '本局回放');
  const skip = !preview && chapters.length > 1;
  const btn = (id, text) => '<button type="button" data-play="' + id + '">' + text + '</button>';
  el.innerHTML = '<div class="studio-header"><span>' + (preview ? '大招预览' : '本局回放') + '</span>' +
    '<strong class="studio-action"></strong>' + btn('exit', preview ? '返回选角' : '返回结算') + '</div>' +
    '<div class="studio-stage"><canvas aria-hidden="true"></canvas></div>' +
    '<div class="studio-controls"><div class="scrubber"><div class="markers" aria-hidden="true"></div>' +
    '<input type="range" aria-label="回放进度" min="0" max="' + Math.round(to - from) + '" step="1" value="0"></div>' +
    '<div class="transport">' + btn('play','暂停') + (skip ? btn('prev','上一招') + btn('next','下一招') : '') +
    '<span class="studio-time"></span>' + btn('speed','1×') + '</div></div>';
  document.body.appendChild(el);
  el.showModal();
  const grab = selector => el.querySelector(selector);
  const playButton = grab('[data-play=play]');
  const speedButton = grab('[data-play=speed]');
  const bar = grab('input');
  const time = grab('.studio-time');
  const label = grab('.studio-action');
  const marks = grab('.markers');
  const stage = new BattleStage(grab('canvas'), pair, arena, images, onSound);
  const run = new ReviewTrack(stage, timeline, reduced);
  for (const action of actions) {
    const tick = document.createElement('i');
    tick.className = (action.side ? 'mint' : 'coral') + (action.type === 'super' ? ' special' : '');
    tick.style.left = (action.at + impactDelay[action.type] - from) * 100 / (to - from) + '%';
    marks.appendChild(tick);
  }

  let at = from, speed = 1, playing = true, last = performance.now(), frame = 0, current;
  function paint(seek = false) {
    run.sample(at, seek);
    const chapter = chapters.findLast(e => e.jump <= at) ?? chapters[0];
    if (chapter !== current) {
      current = chapter;
      const primary = chapter.moves[0];
      const hero = pair[primary.side];
      label.className = 'studio-action ' + (primary.side ? 'mint' : 'coral');
      label.textContent = chapter.moves.length > 1 ? pair[0].name + ' × ' + pair[1].name + ' · 对招'
        : hero.name + ' · ' + moveName(hero, primary);
    }
    if (skip) {
      grab('[data-play=prev]').disabled = chapter === chapters[0];
      grab('[data-play=next]').disabled = chapter === chapters.at(-1);
    }
    bar.value = Math.round(at - from);
    time.textContent = showTime(at - from) + ' / ' + showTime(to - from);
    bar.setAttribute('aria-valuetext',time.textContent);
    const caption = playing ? '暂停' : at >= to ? '重播' : '播放';
    if (playButton.textContent !== caption) playButton.textContent = caption;
  }
  function advance(now) {
    frame = 0;
    at = Math.min(to, at + Math.max(0, now - last) * speed);
    if (at >= to) playing = false;
    last = now;
    paint();
    if (playing) frame = requestAnimationFrame(advance);
  }
  function seek(ms, resume) {
    cancelAnimationFrame(frame);
    at = Math.max(from, Math.min(to, ms));
    playing = resume && at < to;
    last = performance.now();
    paint(true);
    if (playing) frame = requestAnimationFrame(advance);
  }
  function toggle() { seek(at >= to ? from : at, !playing); }
  function skipMove(forward) {
    const target = chapters[chapters.indexOf(current) + (forward ? 1 : -1)];
    if (target) seek(target.jump, true);
  }
  el.addEventListener('click', e => {
    switch (e.target.closest('button')?.dataset.play) {
      case 'exit': el.close(); break;
      case 'play': toggle(); break;
      case 'prev': skipMove(false); break;
      case 'next': skipMove(true); break;
      case 'speed':
        speed = speed === 1 ? .5 : speed === .5 ? .25 : 1;
        speedButton.textContent = speed + '×';
        if (at >= to) seek(from, true);
        break;
    }
  });
  speedButton.title = '切换回放速度';
  bar.addEventListener('input', () => seek(from + Number(bar.value), false));
  el.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      seek(at + (e.key === 'ArrowRight' ? 1 : -1) * 1000 / 60, false);
    } else if (e.key === ' ' && e.target.tagName !== 'BUTTON') {
      e.preventDefault(); toggle();
    }
  });
  const suspend = () => { if (document.hidden) seek(at, false); };
  const redraw = () => { if (!playing) paint(true); };
  window.addEventListener('resize', redraw);
  document.addEventListener('visibilitychange',suspend);
  el.addEventListener('close', () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', redraw);
    document.removeEventListener('visibilitychange',suspend);
    el.remove();
    onExit();
  }, { once:true });
  playButton.focus({ preventScroll:true });
  seek(from, true);
}
