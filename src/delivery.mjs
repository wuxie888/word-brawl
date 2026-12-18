// No third-party requests on forks, the offline edition, or data-saver clients.
// The production mirror only serves immutable, digest-checked static files.
const mirror = 'https://wuxie888.github.io/word-brawl/';
const jobs = new Map();
const urls = new Map();
const active = [0, 0];
let probe;
let blockedUntil = 0;
let backup = false;
let startedAt = 0;
let received = 0;

function canAssist() {
  const connection = globalThis.navigator?.connection;
  return globalThis.location?.origin === 'https://wordbrawl.wuxie.space' &&
    !connection?.saveData && !['slow-2g','2g'].includes(connection?.effectiveType) &&
    Date.now() >= blockedUntil;
}

// A single URL per compressed sheet is shared by canvas and the HUD. Decoded
// images have a separate, smaller LRU. Browser revokes these on document exit.
export function delivered(file) {
  return urls.get(file);
}

export function transferred(file) {
  return jobs.get(file)?.loaded ?? 0;
}

async function checked(blob, job) {
  if (blob.size !== job.size) return false;
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('') === job.hash;
}

// Keep successful mirror responses for the next visit, even when the mirror
// is then unreachable. Normal origin downloads use its year-long HTTP cache.
async function mirrorCache(url, blob) {
  try {
    const cache = await caches.open('word-brawl-assist-v1');
    if (!blob) return (await cache.match(url))?.blob();
    await cache.put(url, new Response(blob));
    const keys = await cache.keys();
    for (const key of keys.slice(0, -48)) await cache.delete(key);
  } catch { /* Private browsing and quota failures must not block play. */ }
}

async function load(job, lane, request) {
  const target = lane ? new URL(job.path, mirror) : job.url;
  const response = await fetch(target, {
    signal: request.signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    priority: job.priority, cache: job.retry ? 'reload' : 'default'
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    request.lastData = performance.now();
    bytes += value.byteLength;
    if (!lane) received += value.byteLength;
    if (bytes > job.size) {
      await reader.cancel();
      throw new Error('资源大小错误');
    }
    job.loaded = Math.max(bytes, job.loaded);
    chunks.push(value);
  }
  const blob = new Blob(chunks, { type: 'image/webp' });
  if (!await checked(blob, job)) throw new Error('资源校验失败');
  return blob;
}

function drain() {
  if (!jobs.size) {
    clearInterval(probe);
    probe = null;
    backup = false;
    return;
  }
  if (!probe) {
    received = 0;
    startedAt = performance.now();
    probe = setInterval(() => {
      const now = performance.now();
      for (const job of jobs.values()) {
        for (const [lane, request] of job.requests) {
          // A progressing transfer on a slow link must never restart on a
          // fixed deadline. Only time out a socket that has gone silent.
          if (now - request.lastData > (lane ? 6500 : 18000)) request.abort();
        }
      }
      const elapsed = now - startedAt;
      if (!backup && elapsed > 2000 && received / elapsed < 480 && canAssist()) {
        backup = true;
        drain();
      }
    }, 500);
  }

  // Assign different files to each connection. The origin can always reclaim
  // work assigned to an unreachable mirror without waiting for its timeout.
  const list = [...jobs.values()].sort((a,b) => Number(b.priority === 'high') - Number(a.priority === 'high'));
  for (const lane of [0, 1]) {
    if (lane && !backup) continue;
    for (const job of list) {
      if (active[lane] >= (lane ? 2 : 6)) break;
      if (!job.requests.size) start(job, lane);
    }
    if (!lane) {
      for (const job of list) {
        if (active[0] >= 6) break;
        if (!job.requests.has(0) && !job.retry) start(job, 0);
      }
    }
    // A slow final sheet can otherwise hold up every remaining frame.
    if (lane && active[lane] === 0) {
      const tail = list.find(job => job.loaded < job.size * .4 && !job.requests.has(1));
      if (tail) start(tail, lane);
    }
  }
}

async function start(job, lane) {
  const request = new AbortController();
  request.lastData = performance.now();
  job.requests.set(lane, request);
  active[lane]++;
  try {
    const blob = await load(job, lane, request);
    if (jobs.get(job.file) !== job) return;
    jobs.delete(job.file);
    job.resolve(blob);
    job.requests.get(1 - lane)?.abort();
    if (lane) void mirrorCache(job.url, blob);
  } catch {
    if (jobs.get(job.file) !== job) return;
    if (lane) {
      blockedUntil = Date.now() + 60000;
      backup = false;
    } else {
      job.failures++;
      job.retry = true;
      if (job.failures === 1) backup = canAssist();
    }
    if (job.failures >= 2 && !job.requests.has(1 - lane)) {
      jobs.delete(job.file);
      job.reject(new Error('无法读取 ' + job.file));
    }
  } finally {
    job.requests.delete(lane);
    active[lane]--;
    drain();
  }
}

const pending = new Map();
export function transfer(file, url, priority = 'high') {
  const path = globalThis.__WORD_BRAWL_FILES__?.[file];
  const info = globalThis.__WORD_BRAWL_HASHES__?.[file];
  if (!path || !info || !globalThis.crypto?.subtle || !globalThis.ReadableStream ||
      !url.startsWith('http')) return Promise.resolve(url);
  if (urls.has(file)) return Promise.resolve(urls.get(file));
  if (pending.has(file)) return pending.get(file);
  const [hash, size] = info;
  const job = { file, path, hash, size, url, priority, failures: 0, loaded: 0, requests: new Map() };
  const result = (async () => {
    let blob;
    if (globalThis.location?.origin === 'https://wordbrawl.wuxie.space') blob = await mirrorCache(url);
    if (!blob || !await checked(blob, job)) {
      blob = await new Promise((resolve,reject) => {
        jobs.set(file,Object.assign(job, {resolve,reject}));
        drain();
      });
    }
    const src = URL.createObjectURL(blob);
    urls.set(file, src);
    return src;
  })().finally(() => pending.delete(file));
  pending.set(file,result);
  return result;
}
