let context;
let master;
let drumBus;
let noiseSource;
let musicTimer = null;
let spoken = [];
let currentSpeech = null;
let musicStep = 0;
let nextStep = 0;
let intensity = 0;
let effects = true;

export function resumeAudio() {
  const AudioEngine = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioEngine) return;
  try {
    if (!context) {
      context = new AudioEngine();
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -16;
      limiter.knee.value = 12;
      limiter.ratio.value = 6;
      limiter.attack.value = .004;
      limiter.release.value = .18;
      master = context.createGain();
      master.gain.value = .83;
      master.connect(limiter);
      limiter.connect(context.destination);
      drumBus = context.createGain();
      drumBus.connect(master);
      noiseSource = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const noise = noiseSource.getChannelData(0);
      for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  } catch { /* The quiz also runs on browsers that block audio. */ }
}

export function enableSound(on) {
  effects = on;
  if (on) resumeAudio();
  if (!master) return;
  master.gain.setTargetAtTime(on ? .83 : 0, context.currentTime, .008);
}

function connect(source, start, duration, volume, attack, pan, music) {
  const amp = context.createGain();
  amp.gain.setValueAtTime(.0001, start);
  amp.gain.exponentialRampToValueAtTime(volume, start + attack);
  amp.gain.exponentialRampToValueAtTime(.0001, start + duration);
  source.connect(amp);
  const dest = music ? drumBus : master;
  if (pan && context.createStereoPanner) {
    const tilt = context.createStereoPanner();
    tilt.pan.value = pan;
    amp.connect(tilt).connect(dest);
  } else amp.connect(dest);
}

function note(f, to, duration, vol, type = 'sine', delay = 0, pan = 0, music = false, ramp = .004) {
  const start = context.currentTime + Math.max(0, delay);
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(f, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
  connect(oscillator, start, duration, vol, ramp, pan, music);
  oscillator.start(start);
  oscillator.stop(start + duration + .01);
}

function hiss(f, to, duration, vol, delay, pan = 0, music = false, ramp = .004, q = .82) {
  const start = context.currentTime + Math.max(0, delay);
  const sample = context.createBufferSource();
  sample.buffer = noiseSource;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + duration);
  sample.connect(filter);
  connect(filter, start, duration, vol, ramp, pan, music);
  sample.start(start, Math.random() * (.9 - duration), duration);
  sample.stop(start + duration + .01);
}

export function sound(type, hero, side = 0, combo = 1) {
  if (!effects || !context || !master || context.state !== 'running') return;
  const pan = side === 1 ? .32 : -.32;
  const arc = hero?.style === 'kick';
  const power = 1 + Math.min(3, combo) * .095;
  switch (type) {
    case 'menu':
      note(600, 375, .074, .045, 'triangle');
      hiss(2800, 763, .059, .055, 0);
      break;
    case 'pick':
      note(329, 660, .116, .083, 'triangle', 0, pan);
      note(494, 740, .137, .063, 'triangle', .045, pan);
      hiss(1400, 340, .18, .11, 0, pan);
      break;
    case 'count':
      note(248, 218, .18, .17);
      note(496, 436, .095, .055, 'triangle');
      break;
    case 'start':
      [293.66, 440, 587.33].forEach((f,i) => note(f, f * .975, .58, .104, 'triangle', i * .072));
      hiss(1500, 110, .48, .34, 0);
      break;
    case 'attack':
      note(arc ? 526 : 392, arc ? 789 : 587, .122, .076, 'triangle', 0, pan);
      hiss(470, arc ? 5400 : 2670, .24, .24, .048, pan, false, .125);
      hiss(1523, 244, .14, .16, .185, -pan);
      break;
    case 'step':
    case 'plant':
      note(type === 'step' ? 161 : 109, 39, .147, .18, 'sine', 0, pan);
      hiss(810, 181, .083, .24, 0, pan);
      break;
    case 'hit':
    case 'super-hit': {
      const big = type === 'super-hit';
      note(big ? 205 : 179, 32, big ? .55 : .286, big ? .776 : .43 * power, 'sine', 0, -pan);
      note(arc ? 694 : 418, 94, .113, .16 * power, 'triangle', .002, -pan);
      hiss(2300, 278, .16, .68, 0, -pan);
      hiss(365, 82, .298, .61, .025, -pan);
      hiss(5250, 1340, .052, .225, .013, -pan);
      if (big) {
        note(87, 36, .78, .39, 'sine', .083);
        hiss(683, 87, .84, .58, .068);
        for (let n = 0; n < 6; n++) {
          hiss(arc ? 5941 : 2110, 287, .139, .197, n * .047, (n % 2 ? -1 : 1) * .53);
          if (arc) note(1053 + n * 108, 383, .09, .035, 'sawtooth', n * .037);
        }
      }
      break;
    }
    case 'timeout':
    case 'wrong':
      note(209, 95, .167, .098, 'triangle', 0, pan);
      note(164, 74, .184, .089, 'triangle', .079, pan);
      break;
    case 'shield':
      [881, 1383, 1822, 2390, 4110].forEach((f,i) => note(f, f * .87, .475 - i * .069, .086 / (1 + i * .52), 'sine', i * .014, -pan));
      hiss(4240, 1356, .34, .311, 0, -pan);
      break;
    case 'ready':
      [783,988,1318].forEach((f,i) => note(f, f, .272, .056, 'sine', .045 * i, pan));
      break;
    case 'super':
      hiss(127, arc ? 4710 : 2260, .663, .346, 0, pan, false, .391);
      note(arc ? 239 : 71, arc ? 1372 : 246, .571, .218, 'triangle', 0, pan, false, .248);
      note(arc ? 880 : 119, arc ? 1810 : 363, .351, .048, 'sawtooth', .112, -pan, false, .11);
      for (let n = 0; n < 6; n++) {
        const pitch = arc ? [392,494,587,740,988,1175][n] : 77 + n * 26;
        note(pitch, pitch * 1.16, .155, .097, 'triangle', .06 * n + .07, pan * (1 - n * .35));
      }
      hiss(3861, 231, .211, .413, .484, -pan, false, .07);
      break;
    case 'ko':
      note(128, 40, .81, .46);
      [293.66, 369.99, 440, 587.33, 880].forEach((f,i) => {
        note(f, f, .86, .144, 'triangle', .09 * i);
        note(f * .5, f * .5, .93, .094, 'sine', .09 * i);
      });
      break;
  }
}

// Sixteenth notes on Web Audio's sample clock; the interval only fills a
// short look-ahead queue. The last quarter of either life bar adds a lead.
function musicTick() {
  if (nextStep < context.currentTime - .15) nextStep = context.currentTime;
  while (nextStep < context.currentTime + .116) {
    const delta = nextStep - context.currentTime;
    const i = musicStep % 16;
    const bar = Math.floor(musicStep / 16) % 8;
    const root = [73.42,73.42,58.27,65.41,73.42,87.31,58.27,65.41][bar];
    if (i % 4 === 0 || i === 10 && bar % 2) {
      note(134, 47, .18, .248, 'sine', delta, 0, true);
      hiss(2150, 260, .045, .082, delta, 0, true);
    }
    if (i === 4 || i === 12 || i === 15 && bar === 7) {
      hiss(1983, 467, .21, .144, delta, 0, true);
      note(269, 143, .128, .076, 'triangle', delta, 0, true);
    }
    if (i % 2 === 0 || intensity) hiss(8320, 5212, i % 4 === 2 ? .101 : .047, i % 2 ? .018 : .041, delta, i % 4 ? .235 : -.235, true);
    if ([0,3,6,7,9,10,14].includes(i)) {
      const bass = root * (i === 7 || i === 14 ? 2 : 1);
      note(bass, bass * .993, .219, .095, 'triangle', delta, 0, true);
      note(bass * 2, bass * 2, .149, .027, 'sawtooth', delta, 0, true);
    }
    if (i === 2 || i === 11) {
      for (const partial of [2,3,4.02]) note(root * partial, root * partial * .997, .4, .025, 'triangle', delta, .24, true);
    }
    if (intensity || bar >= 4) {
      const tune = [8, 0, 6, 0, 0, 8, 0, 12, 0, 6, 8, 0, 0, 4, 6, 0][i];
      if (tune) note(root * tune, root * tune, .177, .032, 'triangle', delta, -.22, true);
    }
    musicStep++;
    nextStep += 60 / (intensity ? 157 : 138) / 4;
  }
}

export function setTension(on) { intensity = on ? 1 : 0; }

export function fightMusic() {
  if (musicTimer !== null || !context || !effects || !drumBus) return;
  musicStep = 0;
  nextStep = context.currentTime + .035;
  drumBus.gain.setTargetAtTime(.692, context.currentTime, .045);
  musicTick();
  musicTimer = setInterval(musicTick, 44);
}

export function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = null;
  if (drumBus) drumBus.gain.setTargetAtTime(0, context.currentTime, .024);
}

function speakNext() {
  if (currentSpeech || !spoken.length || !window.speechSynthesis) return;
  const text = spoken.shift();
  const item = new SpeechSynthesisUtterance(text);
  item.lang = 'en-US';
  item.rate = .9;
  const voices = speechSynthesis.getVoices();
  const voice = voices.find(candidate => candidate.localService && candidate.lang === 'en-US') ??
    voices.find(candidate => candidate.lang === 'en-US');
  if (voice) item.voice = voice;
  item.onend = item.onerror = () => {
    if (currentSpeech !== item) return;
    currentSpeech = null;
    speakNext();
  };
  currentSpeech = item;
  try {
    speechSynthesis.speak(item);
  } catch {
    currentSpeech = null;
  }
}

export function say(text) {
  if (!window.speechSynthesis) return false;
  spoken.push(text);
  // Keep speech close to the corresponding answer when both players are quick.
  if (spoken.length > 2) spoken = spoken.slice(-2);
  speakNext();
  return true;
}

export function stopSpeech() {
  spoken = [];
  currentSpeech = null;
  window.speechSynthesis?.cancel();
}

