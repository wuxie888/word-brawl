import { builtins, modes, defaults, textToWords, playable, validateImport, newId } from './words.mjs';
import { heroes, stages, illustrated, art, portrait, wordArt } from './art.mjs';
import { volumeIcon, mutedIcon } from './icons.mjs';
import { enableSound, setTension, sound, say, stopSpeech, fightMusic, stopMusic } from './audio.mjs';
import { createMatch, answer, releaseSuper, step, togglePause } from './battle.mjs';
import { BattleStage } from './stage.mjs';
import { matchView, connectPads, paintPanel } from './match-view.mjs';
import { prepareEntry, showEntry } from './entry.mjs';
import { rememberMove, previewTape, openReview } from './replay.mjs';
import { animateRoster } from './selection.mjs';

const app = document.querySelector('#app');
const notice = document.querySelector('#notice');
const announcement = document.querySelector('#announcement');
const settingsKey = 'word-brawl-settings-v1';
const listKey = 'word-brawl-lists-v1';
const labels = ['橙队', '青队'];
const keys = ['ASDF', 'JKL;'];
const physicalKeys = { KeyA: 'A', KeyS: 'S', KeyD: 'D', KeyF: 'F', KeyJ: 'J', KeyK: 'K', KeyL: 'L', Semicolon: ';', KeyQ: 'Q', KeyP: 'P' };
const speechSupported = 'speechSynthesis' in window;
const reducedBattleMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const sideClasses = ['coral', 'mint'];

function loadLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function storeLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { toast('浏览器无法保存这次修改。建议导出词表备份。'); return false; }
}

let options = { ...defaults, ...loadLocal(settingsKey, {}) };
let custom = loadLocal(listKey, []);
if (!Array.isArray(custom)) custom = [];
custom = custom.filter(list => list?.custom && Array.isArray(list.words) && playable(list.words));
let screen = 'home';
let listsBack = 'home';
let listFilter = 'all';
let teams = ['全部', '全部'];
let editing = null;
let match = null;
let pendingArt = null;
let thumbnailTimer;
let thumbnailsShown = false;
let stage = null;
let paintings = null;
let selectBack = 'home';
let launchId = 0;
let lastCount = 0;
let moves = [];
let stopRoster;
let pickedAt = [0, 0];
let battleRefs = [];
let frame = 0;
let toastHandle = 0;
const root = document.documentElement;
for (const [name, file] of [['poster','faceoff'],['vertical','vertical'],['ink','versus'],['callouts','callouts']]) {
  root.style.setProperty('--' + name + '-art', 'url("' + art(file + '.webp') + '")');
}

function activeList() {
  return [...builtins, ...custom].find(item => item.id === options.listId) ?? builtins[0];
}

function heroFor(side) {
  return heroes.find(hero => hero.id === options.roster?.[side]) ?? heroes[side];
}

function playerName(side) {
  return options.names?.[side]?.trim() || labels[side];
}

function persistOptions() {
  storeLocal(settingsKey, options);
}

function toast(text) {
  notice.textContent = text;
  notice.hidden = false;
  clearTimeout(toastHandle);
  toastHandle = setTimeout(() => notice.hidden = true, 3200);
}

function safe(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function control(text, action, className = '', attrs = '') {
  return '<button type="button" class="' + className + '" data-action="' + action + '" ' + attrs + '>' + text + '</button>';
}

function primary(text, action, attrs = '') {
  return control(text, action, 'button primary press', attrs);
}

function svg(path, label = '') {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>' + label;
}

const fullscreenIcon = svg('M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5');
const forwardIcon = svg('M3 12h17m-7-7 7 7-7 7');
const diceIcon = svg('M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M7 7h.1M17 7h.1M12 12h.1M7 17h.1M17 17h.1');
const gearIcon = svg('M3 7h6m4 0h8M3 17h11m4 0h3M9 4v6m7 4v6');
const bookIcon = svg('M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14');
const backIcon = svg('m15 5-7 7 7 7');

function soundControl() {
  return control(options.sound ? volumeIcon : mutedIcon, 'sound', 'icon-button',
    'aria-label="' + (options.sound ? '静音' : '打开音效') + '" title="' + (options.sound ? '静音' : '打开音效') + '"');
}

function fullControl() {
  if (!document.documentElement.requestFullscreen) return '';
  return control(fullscreenIcon, 'fullscreen', 'icon-button', 'aria-label="切换全屏" title="切换全屏"');
}

function header(title, back, extra = '') {
  return '<header class="screen-header">' + control(backIcon + '返回', back, 'back') +
    '<h1>' + title + '</h1><div class="header-actions">' + extra + soundControl() + fullControl() + '</div></header>';
}

function show(which, decks) {
  cancelAnimationFrame(frame);
  announcement.textContent = '';
  launchId++;
  app.inert = false;
  if (screen === 'battle' && which !== 'battle') {
    stopSpeech();
    stopMusic();
    pendingArt = null;
    stage = null;
    battleRefs = [];
    paintings = null;
  }
  if (which !== 'battle' && which !== 'result') moves = [];
  screen = which;
  if (which === 'select') pickedAt = [performance.now(),performance.now()];
  render();
  if (which === 'battle') {
    stage = new BattleStage(app.querySelector('canvas'), [heroFor(0), heroFor(1)], options.stage, paintings,
      (...cue) => { if (options.sound) sound(...cue); });
    battleRefs = connectPads(app, decks);
    lastCount = 0;
    frame = requestAnimationFrame(tick);
  }
}

function render(changed = null) {
  clearTimeout(thumbnailTimer);
  stopRoster?.();
  stopRoster = undefined;
  const focused = app.contains(document.activeElement) && app.classList.contains('screen-' + screen)
    ? document.activeElement.closest('button[data-action]') : null;
  const selected = focused ? Object.entries(focused.dataset) : null;
  app.className = 'screen screen-' + screen;
  const views = { home: homeView, setup: setupView, select: selectionView, lists: listsView, edit: editView, rules: rulesView, battle: battleView, result: resultView };
  const scroll = [...app.querySelectorAll('.roster-grid,.setup-body,.list-grid,.manager-grid,.rule-panel,.roster-body')].map(node => [node.scrollLeft,node.scrollTop]);
  root.style.setProperty('--arena-art', 'url("' + art(options.stage + '.webp') + '")');
  root.dataset.calm = String(quietMotion());
  app.innerHTML = views[screen]();
  if (screen === 'select') {
    // Start the right matchup on every fighter or stage change. The portrait
    // previews share the decoded attack sheets with the upcoming match.
    warmEntry();
    scheduleThumbnails();
    stopRoster = animateRoster(app,[heroFor(0),heroFor(1)],pickedAt,changed,quietMotion());
  }
  app.querySelectorAll('.roster-grid,.setup-body,.list-grid,.manager-grid,.rule-panel,.roster-body').forEach((node,i) => {
    if (scroll[i] && selected) node.scrollTo(...scroll[i]);
  });
  if (selected) {
    const replacement = [...app.querySelectorAll('button[data-action]')].find(button =>
      !button.disabled && selected.every(([key, value]) => button.dataset[key] === value));
    replacement?.focus({ preventScroll: true });
  }
}

function quietMotion() {
  return options.motion === 'low' || reducedBattleMotion.matches;
}

function homeView() {
  return '<main class="splash"><div class="cover-art" aria-hidden="true"></div>' +
    '<div class="flecks" aria-hidden="true">' + Array.from({ length: 30 }, (_,i) =>
      '<i style="--x:' + (i * 41.631 % 100) + '%;--y:' + (i * 3.213 % 99) + '%;--delay:-' + (i * .37) + 's"></i>').join('') +
    '</div><div class="home-tools">' + control('?', 'rules', 'icon-button help', 'title="玩法说明" aria-label="玩法说明"') + soundControl() + fullControl() +
    '</div><h1 class="title-mark"><img src="' + art('logo.webp') + '" alt="单词大作战 WORD BRAWL"></h1>' +
    '<div class="home-actions"><div class="start-frame">' + control('<span>开始对战</span>' + forwardIcon, 'select', 'start-game press') +
    '</div><div class="home-minor">' + control(gearIcon + '<span>对战设置</span>', 'setup', 'slash-button press') +
    control(bookIcon + '<span>词表管理</span>', 'open-lists', 'slash-button press') + '</div></div></main>';
}

function rulesView() {
  return header('玩法说明','home') + '<main class="rules-body panel"><div class="rules-banner"></div>' +
    '<section><h2>两人同屏，各答各的题</h2><p>看图或读题，点击正确答案。也可以一人用键盘左边，一人用右边。</p>' +
    '<div class="keys-guide">' + [0,1].map(side => '<div class="' + sideClasses[side] + '"><strong>P' + (side+1) + ' ' +
      labels[side] + '</strong><div>' + [...keys[side]].map(k => '<kbd>' + k + '</kbd>').join('') + '</div><b>必杀 <kbd>' +
      ['Q','P'][side] + '</kbd></b></div>').join('') + '</div>' +
    '<p><strong>连击</strong>　答对就出招，连续答对伤害更高。连对三题后，点击发光的必杀键或按 Q / P。</p>' +
    '<p><strong>反击</strong>　答错或超时会清空连击和能量，对手最多回复 90 点生命。错词会再次出现。</p>' +
    '<p><strong>胜负</strong>　护盾能挡一次致命普攻。必杀能直接破盾。先将对方生命打到零就赢了。</p>' +
    '</section></main><footer class="screen-footer"><span>Esc 暂停或继续</span>' + primary('选择格斗家' + forwardIcon,'select') + '</footer>';
}

function listTabs() {
  return '<div class="filter-row">' + [['all','全部'],['小学','小学'],['初中','初中'],['custom','我的词表']].map(([id, name]) =>
    control(name, 'filter', 'pill', 'aria-pressed="' + (listFilter === id) + '" data-value="' + id + '"')).join('') + '</div>';
}

function filteredLists() {
  return [...builtins, ...custom].filter(item =>
    listFilter === 'all' || (listFilter === 'custom' ? item.custom : item.grade === listFilter));
}

function chips(entries, key, active, allowed = () => true) {
  return '<div class="options">' + entries.map(([value, text]) =>
    control(text, 'option', 'pill', 'aria-pressed="' + (value === active) + '" data-field="' + key +
      '" data-value="' + value + '"' + (!allowed(value) ? ' disabled' : ''))).join('') + '</div>';
}


function setupView() {
  const list = activeList();
  const hasArt = illustrated.has(list.id);
  const visibleLists = filteredLists();
  return header('对战设置', 'home', control('词表管理', 'open-lists', 'button secondary compact')) +
    '<main class="setup-body"><section class="panel list-panel"><div class="panel-title"><h2>选择词表</h2><span>' +
    safe(list.name) + ' · ' + list.words.length + ' 词</span></div>' + listTabs() +
    '<div class="list-grid">' + (visibleLists.length ? visibleLists.map(item => control(
      (illustrated.has(item.id) ? '<img alt="" src="' + wordArt(item.id,item.words[0].en) + '">' : '<b class="tile-glyph">' + bookIcon + '</b>') + '<div><strong>' + safe(item.name) + '</strong><span>' + safe(item.grade) + ' · ' + item.words.length + ' 词' +
      (illustrated.has(item.id) ? ' · 配图' : '') + '</span></div>', 'list-select', 'list-tile',
      'aria-pressed="' + (item.id === list.id) + '" data-id="' + safe(item.id) + '"')).join('') :
      '<p class="empty">这里还没有词表。</p>') + '</div></section>' +
    '<section class="panel rule-panel"><div class="panel-title"><h2>出题规则</h2></div>' +
    '<div class="option-group"><h3>题型</h3>' + chips(modes, 'mode', options.mode, value => value !== 'picture' || hasArt) +
    '<p>' + (hasArt ? '这份词表的每个词都有对应图片。' : '看图模式适用于带配图的词表。') + '</p></div>' +
    '<div class="option-group"><h3>对局长度</h3>' + chips([['short','短局'],['normal','标准'],['long','长局']], 'length', options.length) + '</div>' +
    '<div class="option-group"><h3>每题限时</h3>' + chips([[5,'5 秒'],[8,'8 秒'],[10,'10 秒'],[15,'15 秒'],[0,'不限时']], 'seconds', options.seconds) + '</div>' +
    '<div class="option-group"><h3>答后读词</h3>' + chips([[false,'关闭'],[true,'开启']], 'speech', options.speech, value => !value || speechSupported) +
    (!speechSupported ? '<p>当前浏览器没有语音朗读功能。</p>' : '') + '</div>' +
    '<div class="option-group"><h3>对战音乐</h3>' + chips([[false,'关闭'],[true,'开启']], 'music',options.music) + '</div>' +
    '<div class="option-group"><h3>战斗动效</h3>' + chips([['auto','跟随系统'],['low','减少动态']], 'motion',options.motion) + '</div></section></main>' +
    '<footer class="screen-footer"><span>' + safe(list.name) + ' / ' + modes.find(([id]) => id === options.mode)?.[1] + '</span>' + primary('选择格斗家' + forwardIcon, 'select') + '</footer>';
}

function rosterPanel(side) {
  const selected = heroFor(side);
  const group = teams[side];
  const candidates = heroes.filter(hero => group === '全部' || hero.team === group);
  const teamNames = ['全部', ...new Set(heroes.map(hero => hero.team))];
  return '<section class="roster-panel ' + sideClasses[side] + '"><div class="hero-profile">' +
    '<div class="hero-bio"><div class="side-name">P' + (side + 1) + ' · ' + labels[side] + '</div><h2>' + selected.name +
    '</h2><strong>' + selected.species + '</strong><p>' + selected.line + '</p>' +
    control('<span aria-hidden="true">▶</span> ' + selected.move, 'preview', 'signature',
      'aria-label="P' + (side+1) + ' 预览' + selected.move + '" data-side="' + side + '" title="大招预览"') + '</div>' +
    '<div class="hero-preview" aria-hidden="true"><img src="' + portrait(selected) + '" alt=""><canvas></canvas></div></div>' +
    '<div class="filter-row">' + teamNames.map(team => control(team, 'team', 'pill', 'aria-pressed="' + (team === group) +
      '" data-side="' + side + '" data-value="' + team + '"')).join('') + '</div>' +
    '<div class="roster-grid">' + candidates.map(hero => control(
      '<div class="thumb"><img data-portrait="' + portrait(hero) + '" alt="" loading="lazy" fetchpriority="low"></div><span>' + hero.name + '</span>', 'hero', 'hero-tile',
      'data-side="' + side + '" data-id="' + hero.id + '" aria-pressed="' + (selected.id === hero.id) + '"')).join('') +
    '</div><div class="roster-bottom"><label><span class="sr-only">' + labels[side] + '姓名</span><input data-name="' + side +
    '" maxlength="12" placeholder="' + labels[side] + '姓名（可选）" value="' + safe(options.names?.[side]) + '"></label>' +
    control(diceIcon + '随机', 'random-hero', 'button secondary compact', 'data-side="' + side + '"' +
      (candidates.some(hero => hero.id !== selected.id) ? '' : ' disabled')) + '</div></section>';
}


function selectionView() {
  return header('选择格斗家', selectBack, control(gearIcon + '对战设置','setup','button compact secondary')) +
    '<main class="roster-body">' + [0, 1].map(rosterPanel).join('') + '</main>' +
    '<footer class="screen-footer select-footer"><div class="stage-list" aria-label="选择场景">' +
    stages.map(item => control('<span>' + item.name + '</span>', 'option','stage-option',
      'style="background-image:' + (item.id === options.stage ? 'url(' + art(item.id + '.webp') + ')' : 'none') +
      '" data-field="stage" data-value="' + item.id +
      '" aria-pressed="' + (options.stage === item.id) + '"')).join('') +
    '</div><span class="match-summary">' + safe(activeList().name) + ' · ' + modes.find(([id]) => id === options.mode)?.[1] +
    '</span>' + primary('开战' + forwardIcon,'start') + '</footer>';
}

function listsView() {
  const entries = filteredLists();
  return header('词表管理', 'back-from-lists') + '<main class="lists-body panel"><div class="list-toolbar">' +
    listTabs() + '<div class="header-actions">' +
    control('导入 JSON', 'import-lists', 'button secondary compact') + control('导出我的词表', 'export-lists', 'button secondary compact', custom.length ? '' : 'disabled') +
    primary('新建词表', 'new-list') + '</div></div><div class="manager-grid">' +
    (entries.length ? entries.map(item => '<article class="manager-item"><div><h2>' + safe(item.name) + '</h2><p>' +
      safe(item.grade) + (item.unit ? ' · ' + safe(item.unit) : '') + ' · ' + item.words.length + ' 词</p></div><div class="manager-actions">' +
      control(item.custom ? '编辑' : '查看', 'edit-list', 'button secondary compact', 'data-id="' + safe(item.id) + '"') +
      (item.custom ? control('导出', 'export-one', 'button secondary compact', 'data-id="' + safe(item.id) + '"') : '') +
      '</div></article>').join('') : '<p class="empty">还没有自定义词表。点击「新建词表」添加。</p>') +
    '</div><input type="file" id="import-file" accept=".json,application/json" hidden></main>';
}

function editView() {
  const readOnly = editing?.id && !editing.custom;
  const fields = ['小学', '初中', '高中', '其他'];
  const content = editing?.words?.map(word => word.en + '\t' + word.zh).join('\n') ?? '';
  return header(readOnly ? '查看词表' : editing?.id ? '编辑词表' : '新建词表', 'lists') +
    '<main class="edit-body panel"><form id="word-form"' + (readOnly ? ' data-readonly' : '') + '><div class="fields">' +
    '<label>词表名称<input name="name" maxlength="36" required value="' + safe(editing?.name) + '"' + (readOnly ? ' readonly' : '') + '></label>' +
    '<label>学段<select name="grade"' + (readOnly ? ' disabled' : '') + '>' + fields.map(grade =>
      '<option' + (grade === (editing?.grade ?? '小学') ? ' selected' : '') + '>' + grade + '</option>').join('') + '</select></label>' +
    '<label>单元<input name="unit" maxlength="36" value="' + safe(editing?.unit) + '"' + (readOnly ? ' readonly' : '') + '></label></div>' +
    '<div class="editor-columns"><label>词条<textarea name="words" placeholder="apple&#9;苹果&#10;take off&#9;脱下"' +
    (readOnly ? ' readonly' : '') + '>' + safe(content) + '</textarea></label><section class="parsed"><h2 id="parsed-title"></h2><div id="parsed-words"></div></section></div>' +
    (!readOnly ? '<p class="form-help">每行填写英文和中文，可粘贴 Excel 两列。开战需要至少 4 条不同释义。</p>' : '') +
    '<div class="edit-actions">' + (readOnly ? control('复制为我的词表', 'copy-list', 'button secondary') :
      (editing?.id ? control('删除词表', 'delete-list', 'button danger') : '') + '<button class="button primary press" type="submit">保存词表</button>') +
    '</div></form></main>';
}

function renderParsed() {
  const form = document.querySelector('#word-form');
  if (!form) return;
  const { words, rejected } = textToWords(form.elements.words.value);
  document.querySelector('#parsed-title').textContent = '识别到 ' + words.length + ' 个词' + (rejected ? ' · 跳过 ' + rejected + ' 行' : '');
  document.querySelector('#parsed-words').innerHTML = words.map(item =>
    '<div><strong>' + safe(item.en) + '</strong><span>' + safe(item.zh) + '</span></div>').join('');
  const button = form.querySelector('button[type=submit]');
  if (button) button.disabled = !playable(words) || !form.elements.name.value.trim();
}

// A quick start should not download every off-screen portrait and two
// full-size maps behind the loading dialog. The selected art is immediate.
function scheduleThumbnails() {
  if (screen !== 'select' || app.inert) return;
  const show = () => {
    if (app.inert || screen !== 'select') return;
    thumbnailsShown = true;
    for (const img of app.querySelectorAll('[data-portrait]')) img.src = img.dataset.portrait;
    for (const button of app.querySelectorAll('.stage-option[aria-pressed=false]')) {
      button.style.backgroundImage = 'url(' + art(button.dataset.value + '.webp') + ')';
    }
  };
  clearTimeout(thumbnailTimer);
  if (!thumbnailsShown && globalThis.__WORD_BRAWL_FILES__) thumbnailTimer = setTimeout(show, 260);
  else show();
}

function warmEntry() {
  const connection = navigator.connection;
  if (!globalThis.__WORD_BRAWL_FILES__ || document.hidden || app.inert ||
      !['home','select'].includes(screen) || connection?.saveData ||
      ['slow-2g', '2g'].includes(connection?.effectiveType)) return;
  prepareEntry([heroFor(0),heroFor(1)], options.stage, options.mode === 'picture' ? activeList() : null);
}

async function loadEntry(pair, list, walkIn = false) {
  const ticket = ++launchId;
  const entry = prepareEntry(pair, options.stage, list);
  app.inert = true;
  const close = showEntry(entry, pair, () => {
    launchId++;
    app.inert = false;
    close();
    scheduleThumbnails();
  });
  try {
    const pack = await (walkIn ? entry.enter : entry.ready);
    return ticket === launchId ? { ...pack, entry } : null;
  } catch (problem) {
    if (ticket === launchId) {
      toast('载入失败，' + problem.message + '，请重试');
      app.inert = false;
      scheduleThumbnails();
    }
    return null;
  } finally {
    if (ticket === launchId) {
      app.inert = false;
      close();
    }
  }
}

function battleView() {
  root.style.setProperty('--callouts-art', 'url("' + art('callouts.webp') + '")');
  const names = [0,1].map(i => safe(playerName(i)));
  return matchView(match, [heroFor(0), heroFor(1)], names, keys, sideClasses, soundControl() + fullControl());
}

async function startMatch() {
  if (app.inert) return;
  stopSpeech();
  stopMusic();
  enableSound(options.sound);
  if (options.mode === 'picture' && !illustrated.has(activeList().id)) options.mode = 'en';
  persistOptions();
  const pack = await loadEntry([heroFor(0), heroFor(1)], options.mode === 'picture' ? activeList() : null, true);
  if (!pack) return;
  paintings = pack.images;
  moves = [];
  match = createMatch({ ...options }, activeList().words, performance.now());
  setTension(false);
  if (options.sound && options.music) fightMusic();
  show('battle', pack.decks);
  const current = match;
  pendingArt = pack.entry;
  pendingArt.ready.then(({ decks }) => {
    if (match !== current || screen !== 'battle') return;
    battleRefs.forEach((ref,i) => { ref.cards = decks?.[i]; });
    pendingArt = null;
    app.querySelector('.art-wait').hidden = true;
  }, problem => {
    if (match !== current || screen !== 'battle') return;
    show('select');
    toast('载入失败，' + problem.message + '，请重试');
  });
  if (document.hidden) pauseMatch();
}

function tick(now) {
  if (screen !== 'battle') return;
  // On a slow connection keep both fighters moving, with neither player's
  // question clock running. Never cross GO before every effect is decoded.
  const stalled = pendingArt && match.pausedAt === null && now >= match.startAt - 400;
  if (stalled) {
    stage.waited += now + 400 - match.startAt;
    match.startAt = now + 400;
    const status = app.querySelector('.art-wait');
    status.hidden = false;
    const output = status.querySelector('output');
    const value = Math.floor(pendingArt.progress() * 100) + '%';
    if (output.value !== value) output.value = value;
  }
  step(match, now);
  if (match.phase === 'ended') {
    show('result');
    return;
  }
  const visual = match.pausedAt ?? now;
  const origin = match.startAt - 2800;
  const elapsed = Math.max(0, visual - origin);
  const quiet = quietMotion();
  if (match.phase === 'countdown' && options.sound) {
    const counting = Math.ceil((match.startAt - visual) / 933.34);
    if (counting !== lastCount) sound('count');
    lastCount = counting;
  }
  for (const event of match.events.splice(0)) {
    rememberMove(moves, event, origin, elapsed);
    if (event.type === 'ko') stopMusic();
    if (event.word && options.speech) say(event.word);
    stage.cue(event, event.at === undefined ? elapsed : event.at - origin, quiet);
  }
  if (match.pausedAt === null) stage.draw(elapsed, match.players, quiet, stalled);
  setTension(match.players.some(p => p.hp < .25 * match.hp));
  match.players.forEach((fighter, side) => {
    const changes = paintPanel(battleRefs[side], match, side, visual);
    if (changes.feedback) announcement.textContent = labels[side] + (fighter.feedback.correct ? '答对' : '正确答案是 ' + fighter.question.answer);
    if (changes.charged && options.sound) sound('ready', heroFor(side), side);
  });
  if (match.pausedAt === null) frame = requestAnimationFrame(tick);
}

function resultColumn(player, side) {
  const hero = heroFor(side);
  const total = player.correct + player.wrong + player.timeout;
  const accuracy = total ? Math.round(player.correct / total * 100) : 0;
  const stats = [[player.correct + ' / ' + total, '答对'], [accuracy + '%', '正确率'], [player.best, '最高连击'], [player.damage, '造成伤害']];
  const misses = [...player.misses.values()];
  return '<section class="panel result-panel ' + sideClasses[side] + '"><div class="result-top">' + (match.winner === side ? '<i class="victory-mark" aria-label="胜利"></i>' : '') + '<img src="' +
    portrait(hero) + '" alt=""><div><div class="side-name">P' + (side + 1) +
    '</div><h2>' + safe(playerName(side)) + '</h2><span>' + hero.name + '</span></div></div><div class="stat-grid">' +
    stats.map(([value, title]) => '<div><strong>' + value + '</strong><span>' + title + '</span></div>').join('') +
    '</div><div class="wrong-words"><h3>错词复习</h3>' + (misses.length ? misses.map(({ word, resolved }) =>
      '<div class="wrong-word"><div><strong>' + safe(word.en) + '</strong><span>' + safe(word.zh) + '</span></div><span class="' +
      (resolved ? 'resolved' : '') + '">' + (resolved ? '后来答对' : '待巩固') + '</span>' +
      (speechSupported ? control(volumeIcon, 'speak', 'icon-button', 'data-word="' + safe(word.en) + '" aria-label="朗读 ' + safe(word.en) + '"') : '') + '</div>').join('') :
      '<p class="empty">' + (total ? '这局没有错词。' : '这局还没有作答。') + '</p>') + '</div></section>';
}

function resultView() {
  const winner = match.winner;
  return header('本局结算', 'home') + '<main class="result-body"><div class="result-title ' +
    (winner === null ? '' : sideClasses[winner]) + '"><div class="result-overline">' + (winner === null ? 'DRAW' : 'VICTORY') +
    '</div><h2>' + (winner === null ? '势均力敌' : safe(playerName(winner)) + '获胜！') + '</h2></div><div class="result-grid">' +
    match.players.map(resultColumn).join('') + '</div></main><footer class="screen-footer"><div class="header-actions">' +
    control('换词表', 'setup', 'button secondary') + control('换人', 'select', 'button secondary') +
    control('回放', 'replay', 'button replay-button') +
    '</div>' + primary('再来一局', 'start') + '</footer>';
}

async function watchMoves(side) {
  if (app.inert) return;
  const preview = screen === 'select';
  const tape = preview ? previewTape(side) : moves;
  if (!tape.length) return;
  stopSpeech();
  enableSound(options.sound);
  const pair = [heroFor(0), heroFor(1)];
  const pack = await loadEntry(pair, null);
  if (!pack) return;
  scheduleThumbnails();
  try {
    openReview({ pair, arena: options.stage, images: pack.images, moves: tape, preview, reduced: quietMotion(),
      onSound: (...cue) => { if (options.sound) sound(...cue); },
      onExit: () => app.querySelector(preview ? '[data-action=preview][data-side="' + side + '"]' : '[data-action=replay]')?.focus({ preventScroll:true })
    });
  } catch (problem) {
    document.querySelector('.review-studio')?.remove();
    toast('载入失败，' + problem.message + '，请重试');
  }
}

function openEdit(item) {
  editing = item ?? { name: '', grade: '小学', unit: '', words: [], custom: true };
  show('edit');
  renderParsed();
}

function exportLists(items, name) {
  if (!items.length) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, lists: items }, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast('已导出 ' + items.length + ' 份词表');
}

function selectList(id) {
  options.listId = id;
  if (options.mode === 'picture' && !illustrated.has(id)) options.mode = 'en';
}


function pauseMatch() {
  if (!match || !['countdown','playing'].includes(match.phase)) return;
  togglePause(match, performance.now());
  const layer = document.querySelector('#pause-layer');
  layer.hidden = match.pausedAt === null;
  app.querySelector('.battle').classList.toggle('paused', !layer.hidden);
  for (const sibling of layer.parentElement.children) if (sibling !== layer) sibling.inert = !layer.hidden;
  cancelAnimationFrame(frame);
  if (!layer.hidden) {
    stopSpeech();
    stopMusic();
    layer.querySelector('.primary').focus();
  } else {
    if (options.sound && options.music) fightMusic();
    app.querySelector('[data-action=pause]').focus();
    frame = requestAnimationFrame(tick);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'battle' && match?.pausedAt === null) pauseMatch();
});
function fightButton(button) {
  const side = Number(button.dataset.side);
  const time = performance.now();
  if (button.dataset.action === 'answer') answer(match, side, Number(button.dataset.index), time);
  else releaseSuper(match, side, time);
}

app.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const { action, id, value, field, word } = button.dataset;
  const side = Number(button.dataset.side);
  const item = [...builtins, ...custom].find(candidate => candidate.id === id);
  if (options.sound && !['answer','super','sound','pause','start'].includes(action)) {
    enableSound(true);
    sound(action === 'hero' || action === 'random-hero' ? 'pick' : 'menu', undefined, side);
  }
  if (action === 'home') show('home');
  else if (action === 'rules') show('rules');
  else if (action === 'setup') { listFilter = 'all'; show('setup'); }
  else if (action === 'select') { selectBack = screen === 'setup' ? 'setup' : 'home'; teams = [heroFor(0).team, heroFor(1).team]; show('select'); }
  else if (action === 'open-lists') { listsBack = screen; listFilter = 'all'; show('lists'); }
  else if (action === 'back-from-lists') { listFilter = 'all'; show(listsBack); }
  else if (action === 'lists') show('lists');
  else if (action === 'filter') { listFilter = value; render(); }
  else if (action === 'list-select') { selectList(id); persistOptions(); render(); }
  else if (action === 'option') {
    options[field] = field === 'seconds' ? Number(value) : ['speech','music'].includes(field) ? value === 'true' : value;
    persistOptions();
    render();
  } else if (action === 'team') { teams[side] = value; render(); }
  else if (action === 'hero') {
    options.roster = [heroFor(0).id, heroFor(1).id];
    options.roster[side] = id;
    persistOptions();
    render(side);
  } else if (action === 'random-hero') {
    const group = heroes.filter(hero => hero.id !== heroFor(side).id && (teams[side] === '全部' || teams[side] === hero.team));
    if (!group.length) return;
    options.roster = [heroFor(0).id, heroFor(1).id];
    options.roster[side] = group[Math.floor(Math.random() * group.length)].id;
    persistOptions();
    render(side);
  } else if (action === 'start') startMatch();
  else if (action === 'preview' || action === 'replay') watchMoves(side);
  else if (action === 'answer' || action === 'super') {
    if (event.pointerType !== 'touch' && !event.sourceCapabilities?.firesTouchEvents) fightButton(button);
  }
  else if (action === 'pause') pauseMatch();
  else if (action === 'speak') { if (!say(word)) toast('当前浏览器无法朗读'); }
  else if (action === 'sound') {
    options.sound = !options.sound;
    enableSound(options.sound);
    if (options.sound) sound('menu');
    persistOptions();
    button.innerHTML = options.sound ? volumeIcon : mutedIcon;
    button.setAttribute('aria-label', options.sound ? '静音' : '打开音效');
    button.title = options.sound ? '静音' : '打开音效';
  } else if (action === 'fullscreen') {
    Promise.resolve(document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())
      .catch(() => toast('当前窗口无法进入全屏'));
  } else if (action === 'import-lists') document.querySelector('#import-file').click();
  else if (action === 'export-lists') exportLists(custom, '单词大作战词表');
  else if (action === 'export-one' && item?.custom) exportLists([item], item.name);
  else if (action === 'new-list') openEdit(null);
  else if (action === 'edit-list' && item) openEdit(item);
  else if (action === 'copy-list') openEdit({ ...editing, id: null, name: (editing.name + '（副本）').slice(0, 36), custom: true });
  else if (action === 'delete-list' && editing?.custom && confirm('删除「' + editing.name + '」？')) {
    custom = custom.filter(list => list.id !== editing.id);
    storeLocal(listKey, custom);
    if (options.listId === editing.id) { selectList(defaults.listId); persistOptions(); }
    show('lists');
    toast('词表已删除');
  }
});

app.addEventListener('input', event => {
  const input = event.target;
  if (input.matches('[data-name]')) {
    options.names = [options.names?.[0] ?? '', options.names?.[1] ?? ''];
    options.names[Number(input.dataset.name)] = input.value.trim();
    persistOptions();
  }
  if (input.closest('#word-form')) renderParsed();
});

app.addEventListener('submit', event => {
  if (event.target.id !== 'word-form') return;
  event.preventDefault();
  if (event.target.hasAttribute('data-readonly')) return;
  const { name, grade, unit, words: input } = event.target.elements;
  const { words } = textToWords(input.value);
  if (!name.value.trim() || !playable(words)) return;
  const entry = { id: editing.id ?? newId(), name: name.value.trim(), grade: grade.value, unit: unit.value.trim(), words, custom: true };
  const existing = custom.findIndex(item => item.id === entry.id);
  if (existing < 0) custom.push(entry);
  else custom[existing] = entry;
  const saved = storeLocal(listKey, custom);
  selectList(entry.id);
  persistOptions();
  listFilter = 'custom';
  show('lists');
  if (saved) toast('词表已保存');
});

app.addEventListener('change', async event => {
  if (event.target.id !== 'import-file') return;
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  try {
    if (file.size > 3_000_000) throw new Error('词表文件太大');
    const received = validateImport(JSON.parse(await file.text()));
    custom = [...custom, ...received];
    const saved = storeLocal(listKey, custom);
    if (screen === 'lists') {
      listFilter = 'custom';
      render();
    }
    if (saved) toast('已导入 ' + received.length + ' 份词表');
  } catch (error) {
    toast(error instanceof SyntaxError ? '文件不是有效的 JSON' : error.message);
  }
});

// The Motion Anything Button Press recipe uses a physical press state.
app.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch' && screen === 'battle') {
    const target = event.target.closest('.answer, .super-key');
    if (target && !target.disabled) {
      event.preventDefault();
      fightButton(target);
    }
  }
  const button = event.target.closest('.press');
  if (button && !button.disabled) button.classList.add('pressed');
});
for (const name of ['pointerup', 'pointercancel', 'pointerout']) {
  app.addEventListener(name, event => {
    const button = event.target.closest('.press');
    if (button && (name !== 'pointerout' || !button.contains(event.relatedTarget))) button.classList.remove('pressed');
  });
}

window.addEventListener('keydown', event => {
  if (app.inert) return;
  if (screen === 'home' && event.key === 'Enter' && !event.repeat && !event.target.closest('button')) {
    event.preventDefault();
    app.querySelector('[data-action=select]').click();
    return;
  }
  if (screen !== 'battle' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape') { event.preventDefault(); pauseMatch(); return; }
  if (match.pausedAt !== null || event.isComposing) return;
  const key = physicalKeys[event.code] ?? event.key.toUpperCase();
  for (let side = 0; side < 2; side++) {
    const index = keys[side].indexOf(key);
    if (index >= 0) { event.preventDefault(); answer(match, side, index, performance.now()); return; }
    if (key === ['Q', 'P'][side]) { event.preventDefault(); releaseSuper(match, side, performance.now()); return; }
  }
});

if (!stages.some(s => s.id === options.stage)) options.stage = defaults.stage;
if (!Array.isArray(options.roster)) options.roster = [...defaults.roster];
if (!Array.isArray(options.names)) options.names = ['', ''];
options.names = [0,1].map(i => typeof options.names[i] === 'string' ? options.names[i].slice(0,12) : '');
options.listId = activeList().id;
if (!modes.some(([id]) => id === options.mode)) options.mode = defaults.mode;
if (!['short','normal','long'].includes(options.length)) options.length = defaults.length;
if (![0,5,8,10,15].includes(options.seconds)) options.seconds = defaults.seconds;
if (options.mode === 'picture' && !illustrated.has(activeList().id)) options.mode = 'en';
show('home');
// Let the title and cover finish first. Do not prefetch the full roster.
window.addEventListener('load', warmEntry, { once:true });
