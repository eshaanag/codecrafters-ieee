// Tiny synthesized sound effects (no files). Muted until the user opts in.
let ctx = null;
let enabled = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, end, dur, type = 'square', vol = 0.06) {
  const a = ensure(); if (!a) return;
  vol *= 0.55;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, end), a.currentTime + dur);
  g.gain.setValueAtTime(vol, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start(); o.stop(a.currentTime + dur);
}
function noise(dur, vol = 0.12, cutoff = 900) {
  const a = ensure(); if (!a) return;
  vol *= 0.55;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

const SOUNDS = {
  hit: () => { tone(220, 90, 0.12, 'square', 0.07); noise(0.08, 0.06, 1800); },
  pop: () => tone(520, 880, 0.1, 'triangle', 0.07),
  chime: () => { tone(660, 990, 0.18, 'triangle', 0.06); setTimeout(() => tone(990, 1320, 0.2, 'triangle', 0.05), 90); },
  door: () => tone(180, 140, 0.14, 'sawtooth', 0.05),
  fuse: () => tone(300, 1400, 1.1, 'sawtooth', 0.04),
  boom: () => { noise(0.7, 0.3, 500); tone(110, 30, 0.6, 'sine', 0.2); },
  step: () => noise(0.04, 0.04, 700),
};

// ---- Background music: calm, sparse, original piano-style ambience (synthesized, no files) --------
const M = { on: false, dark: false, bus: null, timer: 0, wind: null, step: 4, phrase: 0 };
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // C major pentatonic across two octaves
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function buildBus(a) {
  const master = a.createGain(); master.gain.value = 0; master.connect(a.destination);
  const dry = a.createGain(); dry.gain.value = 0.7; dry.connect(master);
  const len = Math.floor(a.sampleRate * 3.2), ir = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  const conv = a.createConvolver(); conv.buffer = ir;
  const wet = a.createGain(); wet.gain.value = 0.55; conv.connect(wet).connect(master);
  const input = a.createGain(); input.connect(dry); input.connect(conv);
  return { master, input };
}

function pianoNote(a, bus, note, vel = 0.5, when = a.currentTime) {
  const f = midi(note), g = a.createGain(), lp = a.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = M.dark ? 1100 : 2200; lp.Q.value = 0.4;
  const dur = M.dark ? 5.5 : 4;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.16 * vel, when + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  [[f, 'sine', 1], [f * 2.003, 'triangle', 0.22], [f * 3.01, 'sine', 0.06]].forEach(([fr, type, v]) => {
    const o = a.createOscillator(), og = a.createGain();
    o.type = type; o.frequency.value = fr; og.gain.value = v;
    o.connect(og).connect(g); o.start(when); o.stop(when + dur + 0.1);
  });
  g.connect(lp).connect(bus.input);
}

function windBed(a, bus) {
  const len = a.sampleRate * 4, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i += 1) { last = last * 0.985 + (Math.random() * 2 - 1) * 0.06; d[i] = last; }
  const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
  const g = a.createGain(); g.gain.value = 0.35;
  const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.3; lfo.connect(lg).connect(g.gain); lfo.start();
  src.connect(lp).connect(g).connect(bus.master); src.start();
  return { src, g };
}

function padChord(a, bus, root) {
  const notes = [root, root + 7, root + 12 + 4], now = a.currentTime, dur = 14;
  notes.forEach((n, i) => {
    const o = a.createOscillator(), g = a.createGain(), lp = a.createBiquadFilter();
    o.type = 'sine'; o.frequency.value = midi(n) * (1 + (i - 1) * 0.0015);
    lp.type = 'lowpass'; lp.frequency.value = 700;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.05, now + 5);
    g.gain.linearRampToValueAtTime(0.0001, now + dur);
    o.connect(lp).connect(g).connect(bus.input); o.start(now); o.stop(now + dur + 0.1);
  });
}
function birdChirp(a, bus) {
  const now = a.currentTime, base = 2300 + Math.random() * 900;
  for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i += 1) {
    const o = a.createOscillator(), g = a.createGain(), t = now + i * 0.13;
    o.type = 'sine'; o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.3), t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.02, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g).connect(bus.input); o.start(t); o.stop(t + 0.12);
  }
}

// soft crickets (surface) — very quiet, gently pulsing
function cricketBed(a, bus) {
  const o = a.createOscillator(), am = a.createOscillator(), amg = a.createGain(), g = a.createGain(), swell = a.createOscillator(), sg = a.createGain();
  o.type = 'sine'; o.frequency.value = 4300;
  am.type = 'square'; am.frequency.value = 17; amg.gain.value = 0.002;
  g.gain.value = 0.0;
  swell.frequency.value = 0.11; sg.gain.value = 0.001;
  const base = a.createConstantSource ? a.createConstantSource() : null;
  am.connect(amg).connect(g.gain); swell.connect(sg).connect(g.gain);
  o.connect(g).connect(bus.input);
  o.start(); am.start(); swell.start();
  return { g };
}
function waterDrip(a, bus) {
  const t = a.currentTime, f = 1300 + Math.random() * 900, o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.12);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  o.connect(g).connect(bus.input); o.start(t); o.stop(t + 0.4);
}
function natureTick() {
  if (!M.on || !ctx) return;
  if (ctx.state === 'running' && !document.hidden) {
    if (M.dark) { if (Math.random() < 0.8) waterDrip(ctx, M.bus); }
    else {
      birdChirp(ctx, M.bus);
      if (Math.random() < 0.4) setTimeout(() => M.on && birdChirp(ctx, M.bus), 700 + Math.random() * 900);
    }
  }
  M.natTimer = setTimeout(natureTick, M.dark ? 3500 + Math.random() * 5000 : 2200 + Math.random() * 4500);
}

function musicTick() {
  if (!M.on || !ctx) return;
  const base = M.dark ? 48 : 60, a = ctx;
  if (a.state === 'running' && !document.hidden) {
    if (M.phrase % 2 === 0) padChord(a, M.bus, (M.dark ? 36 : 48) + [0, 5, 7, 9][Math.floor(Math.random() * 4)]);
    M.phrase += 1;
    const count = 2 + Math.floor(Math.random() * 3);
    let t = a.currentTime + 0.05;
    for (let i = 0; i < count; i += 1) {
      M.step = Math.max(0, Math.min(SCALE.length - 1, M.step + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
      pianoNote(a, M.bus, base + SCALE[M.step], 0.3 + Math.random() * 0.25, t);
      if (i === 0 && Math.random() < 0.6) pianoNote(a, M.bus, base - 12 + SCALE[Math.max(0, M.step - 4)], 0.35, t);
      t += 0.55 + Math.random() * 0.9;
    }
  }
  M.timer = setTimeout(musicTick, 5200 + Math.random() * 6500);
}

function musicStart() {
  const a = ensure(); if (!a || M.on) return;
  M.on = true;
  if (!M.bus) {
    M.bus = buildBus(a);
    M.cricket = cricketBed(a, M.bus);
    M.cricket.g.gain.value = M.dark ? 0 : 0.0045;
  }
  clearTimeout(M.natTimer); M.natTimer = setTimeout(natureTick, 1500);
  M.bus.master.gain.cancelScheduledValues(a.currentTime);
  M.bus.master.gain.linearRampToValueAtTime(0.38, a.currentTime + 4);
  clearTimeout(M.timer); M.timer = setTimeout(musicTick, 600);
}
function musicStop() {
  M.on = false; clearTimeout(M.timer); clearTimeout(M.natTimer);
  if (ctx && M.bus) {
    M.bus.master.gain.cancelScheduledValues(ctx.currentTime);
    M.bus.master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
    setTimeout(() => { if (!M.on && ctx?.state === 'running') ctx.suspend().catch(() => {}); }, 650);
  }
}

export const sfx = {
  get enabled() { return enabled; },
  set(on) { enabled = !!on; if (on) { ensure(); musicStart(); } else musicStop(); },
  mood(dark) {
    const next = !!dark;
    if (M.dark === next) return;
    M.dark = next;
    if (M.cricket && ctx) M.cricket.g.gain.setTargetAtTime(M.dark ? 0 : 0.0045, ctx.currentTime, 1.5);
  },
  play(name) { if (enabled && SOUNDS[name]) SOUNDS[name](); },
};
