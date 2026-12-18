import { closeup, art, wordArt, wordFile } from './art.mjs';
import { boltIcon } from './icons.mjs';

const shieldMark = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 4v6c0 4-4 8-9 10-5-2-9-6-9-10V6Z" fill="currentColor"/><path d="M12 6v12c3-2 5-4 5-7V8Z" fill="#14204a"/></svg>';
const pauseMark = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M5 4h5v16H5zm9 0h5v16h-5z"/></svg>';

function hudPortrait(hero) {
  const { sheet, center, mirrored, top, height } = closeup(hero);
  const x = hero.featured ? (mirrored ? 44 : 54) : center * 100 + 1.3;
  const style = '--face:url(\'' + art(sheet + '.webp') + '\');--face-height:' + 100/height +
    '%;--face-x:' + x + '%;--face-y:' + top/(1-height)*100 + '%;--face-flip:' + (mirrored ? -1 : 1);
  return '<div class="hud-avatar" aria-hidden="true" style="' + style + '"></div>';
}

export function matchView(match, pair, names, keys, classes, tools) {
  const hud = pair.map((hero, i) =>
    '<section class="hud-player ' + classes[i] + '" aria-label="P' + (i + 1) + ' ' + names[i] + '">' +
    hudPortrait(hero) +
    '<div class="hud-info"><div class="hud-identity"><strong>' + hero.name + '</strong>' +
    '<span>P' + (i + 1) + ' · ' + names[i] + '</span><i class="hud-shield" role="img" aria-label="护盾在位">' + shieldMark +
    '</i><b class="hp-value">' + match.hp + '</b></div>' +
    '<div class="health" role="progressbar" aria-label="P' + (i + 1) + ' 生命" aria-valuemin="0" aria-valuemax="' + match.hp + '" aria-valuenow="' + match.hp + '">' +
    '<div class="bar-well"><span class="health-echo"></span><i></i></div></div>' +
    '<div class="hud-meta"><button class="super-key" type="button" data-action="super" data-side="' + i + '" disabled>' +
    '<span class="gauge"><i></i><i></i><i></i></span>' + boltIcon + '<span class="super-name">必杀</span><kbd>' + (i ? 'P' : 'Q') + '</kbd></button>' +
    '<strong class="hud-combo"></strong></div></div></section>'
  );
  const pads = keys.map((group, side) =>
    '<section aria-label="P' + (side + 1) + ' 答题" class="answer-panel ' + classes[side] + '">' +
    '<div class="pad-body">' +
    '<div class="prompt-box"><div class="prompt"><b>P' + (side + 1) + '</b></div>' +
    '<span class="review" hidden>复习</span><span class="clock"></span></div>' +
    '<div class="answers">' + [...group].map((key, index) =>
      '<button type="button" class="answer" data-action="answer" data-side="' + side + '" data-index="' + index + '" disabled>' +
      '<kbd>' + key + '</kbd><span>—</span></button>').join('') + '</div></div><i class="time-track"></i></section>'
  );
  return '<main class="battle"><div class="fight-stage"><canvas aria-hidden="true"></canvas>' +
    '<div class="hud">' + hud[0] + '<div class="hud-mid"><span class="vs-mark" aria-label="对战"></span>' +
    '<button type="button" data-action="pause" title="暂停 (Esc)" aria-label="暂停" class="pause-button">' +
    pauseMark + '</button></div>' + hud[1] + '</div></div>' +
    '<div class="art-wait" role="status" hidden>准备开战 <output></output><button type="button" data-action="select">返回</button></div>' +
    '<div class="battle-answers">' + pads.join('') + '</div>' +
    '<div id="pause-layer" class="modal-layer" hidden><section class="pause-card panel" role="dialog" aria-modal="true" aria-labelledby="paused-title">' +
    '<div class="header-actions">' + tools + '</div><h2 id="paused-title">对战暂停</h2>' +
    '<p>连续答对 3 题，点击必杀或按 Q / P 放大招</p>' +
    '<button type="button" class="button primary press" data-action="pause">继续对战</button>' +
    '<div class="pause-options"><button type="button" class="button secondary" data-action="start">重新开战</button>' +
    '<button type="button" class="button secondary" data-action="home">返回主页</button></div>' +
    '</section></div></main>';
}

// A slow first request must never cost either player part of their timer.
// Separate DOM nodes let both players draw the same card simultaneously.
export async function prepareCards(list, onReady) {
  const decks = [new Map(), new Map()];
  await Promise.all(list.words.map(async ({ en }) => {
    await Promise.all(decks.map(async deck => {
      const img = new Image();
      img.fetchPriority = 'low';
      img.alt = '图片题';
      img.src = wordArt(list.id, en);
      try { await img.decode(); }
      catch { throw new Error('图卡 ' + en + ' 未能载入'); }
      deck.set(en, img);
    }));
    onReady?.(wordFile(list.id, en));
  }));
  return decks;
}

export function connectPads(root, decks) {
  const heads = root.querySelectorAll('.hud-player');
  return [...root.querySelectorAll('.answer-panel')].map((panel, i) => {
    const hud = heads[i];
    const health = hud.querySelector('.health');
    return { hud, panel, health, cards: decks?.[i],
      bar: health.querySelector('i'), echo: health.querySelector('.health-echo'), hpValue: hud.querySelector('.hp-value'),
      shield: hud.querySelector('.hud-shield'), combo: hud.querySelector('.hud-combo'), super: hud.querySelector('.super-key'),
      gauge: [...hud.querySelectorAll('.gauge i')], prompt: panel.querySelector('.prompt'),
      review: panel.querySelector('.review'), clock: panel.querySelector('.clock'), track: panel.querySelector('.time-track'),
      buttons: [...panel.querySelectorAll('.answer')], last: { feedback: null, question: null, hp: -1 }
    };
  });
}

let measurer;
function displayText(container, text, prompt = false) {
  container.textContent = text;
  // Measure at question change only. Keep single words intact even where
  // the classroom browser substitutes a wider local font for Arial Black.
  measurer ??= document.createElement('canvas').getContext('2d');
  const font = getComputedStyle(container);
  measurer.font = font.fontWeight + ' 100px ' + font.fontFamily;
  const measure = str => measurer.measureText(str).width / 100;
  const width = Math.max(1, measure(text));
  // Fit short phrases on two lines if that gives a larger readable size.
  // Only measure natural word breaks. CSS also caps by the button height.
  let widest = width;
  if (!prompt && width > 5.2 && width < 18) {
    for (const gap of text.matchAll(/\s+/g)) {
      const left = text.slice(0,gap.index);
      const right = text.slice(gap.index + gap[0].length);
      widest = Math.min(widest, Math.max(measure(left),measure(right)));
    }
  }
  container.classList.toggle('phrase',widest < width);
  container.style.setProperty('--line-ems', widest.toFixed(3));
  container.style.setProperty('--ems', width.toFixed(3));
  container.classList.toggle('long', width > (prompt ? 4 : 5.2));
  container.classList.toggle('very-long', widest > (prompt ? 9 : 11.7));
}

export function paintPanel(ref, match, side, now) {
  const p = match.players[side];
  const { question, feedback, combo, hp, shield, energy } = p;
  const { last } = ref;
  const changes = { feedback: false, charged: false };
  if (last.hp !== hp) {
    ref.health.classList.toggle('health-drop', hp < last.hp);
    ref.health.setAttribute('aria-valuenow', hp);
    ref.bar.style.transform = ref.echo.style.transform = 'scaleX(' + hp / match.hp + ')';
    ref.hpValue.textContent = hp;
    ref.hud.classList.toggle('critical', hp <= match.hp * .25);
    last.hp = hp;
  }
  if (last.energy !== energy) {
    changes.charged = energy === 3;
    last.energy = energy;
    ref.gauge.forEach((el,i) => el.classList.toggle('full', i < energy));
    ref.super.classList.toggle('charged', energy === 3);
    ref.super.setAttribute('aria-label', 'P' + (side + 1) + (energy === 3 ? ' 释放必杀' : ' 必杀蓄力 ' + energy + '/3'));
  }
  if (last.combo !== combo) {
    last.combo = combo;
    ref.combo.textContent = combo >= 2 ? combo + ' 连击' : '';
  }
  if (last.shield !== shield) {
    last.shield = shield;
    ref.shield.classList.toggle('broken', !shield);
    ref.shield.setAttribute('aria-label', shield ? '护盾在位' : '护盾已破');
  }
  const ready = match.phase === 'playing' && match.pausedAt === null;
  const superDisabled = !ready || energy < 3;
  if (ref.super.disabled !== superDisabled) ref.super.disabled = superDisabled;
  if (question && question !== last.question) {
    last.question = question;
    ref.review.hidden = !question.review;
    ref.prompt.classList.toggle('picture', !question.prompt);
    if (question.prompt) displayText(ref.prompt, question.prompt, true);
    else ref.prompt.replaceChildren(ref.cards.get(question.word.en));
    ref.buttons.forEach((button, i) => displayText(button.querySelector('span'), question.options[i]));
  }
  if (last.feedback !== feedback) {
    changes.feedback = !!feedback;
    last.feedback = feedback;
    ref.buttons.forEach((button, i) => {
      button.classList.toggle('correct', !!feedback && question.options[i] === question.answer);
      button.classList.toggle('wrong', feedback?.index === i && feedback.correct === false);
    });
    ref.panel.classList.toggle('hit', !!feedback?.correct);
    ref.panel.classList.toggle('miss', feedback?.correct === false);
  }
  const enabled = !!(ready && question && !feedback);
  if (last.enabled !== enabled) {
    last.enabled = enabled;
    ref.buttons.forEach(button => button.disabled = !enabled);
  }
  const remaining = p.endsAt - now;
  const timed = match.settings.seconds && Number.isFinite(remaining);
  const stamp = feedback ? (feedback.timedOut ? '超时' : feedback.correct ? '答对' : '答错') :
    timed ? Math.max(1, Math.ceil(remaining / 1000)) + 's' : '';
  if (last.stamp !== stamp) {
    ref.clock.textContent = stamp;
    ref.panel.classList.toggle('danger-time', timed && remaining < 3001);
    last.stamp = stamp;
  }
  if (timed) {
    const v = Math.max(0, Math.min(1, remaining / match.settings.seconds / 1000));
    ref.track.style.transform = 'scaleX(' + v.toFixed(3) + ')';
  } else if (!ref.track.hidden) ref.track.hidden = true;
  if (timed && ref.track.hidden) ref.track.hidden = false;
  return changes;
}
