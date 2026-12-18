import { preloadStage } from './stage.mjs';
import { prepareCards } from './match-view.mjs';

// Share a pending download with the Start button. Keep one prepared matchup,
// so browsing the whole roster cannot pin every decoded sheet in memory.
let prepared;
export function prepareEntry(pair, stage, list = null) {
  const key = JSON.stringify([pair[0].id, pair[1].id, stage, list?.id]);
  if (prepared?.key === key) return prepared;

  const entry = { key, completed: 0, onProgress: null };
  const advance = () => {
    entry.completed++;
    entry.onProgress?.(entry.completed, entry.total);
  };
  const art = preloadStage(pair, stage, advance);
  entry.total = art.total + (list?.words.length ?? 0);
  entry.ready = Promise.all([art.ready, list ? prepareCards(list, advance) : null])
    .then(([, decks]) => ({ images: art.images, decks }));
  prepared = entry;
  // Background loads are speculative. If any image fails, Start can retry.
  entry.ready.catch(() => { if (prepared === entry) prepared = null; });
  return entry;
}

// The bar counts actual decoded sheets and playable cards, not elapsed time.
// Returning from the dialog cancels entry, keeping the loaded files for retry.
export function showEntry(entry, pair, onCancel) {
  const dialog = document.querySelector('#entrance');
  const progress = dialog.querySelector('progress');
  const output = dialog.querySelector('output');
  const form = dialog.querySelector('form');
  const update = (done, total) => {
    progress.max = total;
    progress.value = done;
    output.textContent = done + ' / ' + total;
  };
  const timer = setTimeout(() => {
    dialog.querySelectorAll('h2 span').forEach((name,i) => name.textContent = pair[i].name);
    update(entry.completed, entry.total);
    entry.onProgress = update;
    form.onsubmit = dialog.oncancel = e => {
      e.preventDefault();
      onCancel();
    };
    dialog.showModal();
  }, 180);
  return () => {
    clearTimeout(timer);
    entry.onProgress = null;
    form.onsubmit = dialog.oncancel = null;
    if (dialog.open) dialog.close();
  };
}
