import { wordFile } from './art.mjs';
import { transferred } from './delivery.mjs';
import { preloadStage } from './stage.mjs';
import { prepareCards } from './match-view.mjs';

// Share a pending download with the Start button. Keep one prepared matchup,
// so browsing the whole roster cannot pin every decoded sheet in memory.
let prepared;
export function prepareEntry(pair, stage, list = null) {
  const key = JSON.stringify([pair[0].id, pair[1].id, stage, list?.id]);
  if (prepared?.key === key) return prepared;

  const entry = { key, completed: 0, onProgress: null };
  const complete = new Set();
  const advance = file => {
    complete.add(file);
    entry.completed++;
    entry.onProgress?.(entry.completed, entry.total);
  };
  const art = preloadStage(pair, stage, advance);
  entry.total = art.total + (list?.words.length ?? 0);
  const files = [...art.files, ...(list?.words ?? []).map(({en}) => wordFile(list.id, en))];
  const sizes = globalThis.__WORD_BRAWL_HASHES__;
  const totalBytes = files.reduce((n,f) => n + (sizes?.[f]?.[1] ?? 0), 0);
  entry.progress = () => {
    if (!totalBytes) return entry.completed / entry.total;
    const done = files.reduce((n,f) => n + (complete.has(f) ? sizes[f][1] : transferred(f)), 0);
    return entry.completed === entry.total ? 1 : Math.min(.99, done / totalBytes);
  };
  const decks = list ? prepareCards(list, advance) : null;
  const opening = art.opening.then(() => ({ images: art.images }));
  entry.ready = Promise.all([art.ready, decks]).then(([, cards]) => ({ images: art.images, decks: cards }));
  // Fail immediately if a required effect failed before the walk-in.
  entry.enter = Promise.race([opening, entry.ready]);
  prepared = entry;
  // Background loads are speculative. If any image fails, Start can retry.
  const forget = () => { if (prepared === entry) prepared = null; };
  entry.enter.catch(forget);
  entry.ready.catch(forget);
  return entry;
}

// Stream progress for large sheets, plus fully decoded native images.
// Returning from the dialog cancels entry, keeping the loaded files for retry.
export function showEntry(entry, pair, onCancel) {
  const dialog = document.querySelector('#entrance');
  const progress = dialog.querySelector('progress');
  const output = dialog.querySelector('output');
  const form = dialog.querySelector('form');
  let refresh;
  const update = () => {
    progress.max = 1;
    progress.value = entry.progress();
    output.textContent = Math.floor(progress.value * 100) + '%';
  };
  const timer = setTimeout(() => {
    dialog.querySelectorAll('h2 span').forEach((name,i) => name.textContent = pair[i].name);
    update();
    refresh = setInterval(update, 140);
    entry.onProgress = update;
    form.onsubmit = dialog.oncancel = e => {
      e.preventDefault();
      onCancel();
    };
    dialog.showModal();
  }, 180);
  return () => {
    clearTimeout(timer);
    clearInterval(refresh);
    entry.onProgress = null;
    form.onsubmit = dialog.oncancel = null;
    if (dialog.open) dialog.close();
  };
}
