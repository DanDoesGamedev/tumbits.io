// Synthesised sound and music, no audio files. Volumes are steps 0 (off) to 3.
const STEP = [0, 0.4, 0.7, 1];
let AC = null, fx = null, mus = null, soundVol = 2, musicVol = 1;

export function ac() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    fx = AC.createGain(); mus = AC.createGain();
    for (const g of [fx, mus]) g.connect(AC.destination);
    setVolumes(soundVol, musicVol);
  }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
export function setVolumes(sound, music) {
  soundVol = sound; musicVol = music;
  if (AC) { fx.gain.setTargetAtTime(STEP[sound] * 1.4, AC.currentTime, 0.02); mus.gain.setTargetAtTime(STEP[music], AC.currentTime, 0.05); }
}

function note(out, at, f, d, type, v, f2) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + d);
  g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.0001, at + d);
  o.connect(g).connect(out); o.start(at); o.stop(at + d + 0.02);
}
function tone(f, d, type = 'square', v = 0.05, f2 = 0, delay = 0) { if (soundVol && ac()) note(fx, AC.currentTime + delay, f, d, type, v, f2); }
function hiss(out, at, d, v, lp) {
  const n = Math.floor(AC.sampleRate * d), buf = AC.createBuffer(1, n, AC.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = lp; g.gain.value = v;
  s.connect(f).connect(g).connect(out); s.start(at);
}
function noise(d, v, lp) { if (soundVol && ac()) hiss(fx, AC.currentTime, d, v, lp); }

// Sounds that can fire many times a second get a minimum gap.
const lastAt = {};
const gap = (key, ms, fn) => { const now = performance.now(); if (now - (lastAt[key] || 0) >= ms) { lastAt[key] = now; fn(); } };

export const SFX = {
  select: () => tone(880, .05, 'square', .035),
  assign: () => { tone(660, .06, 'square', .045); tone(990, .08, 'square', .045, 0, .05); },
  nope: () => tone(150, .12, 'sawtooth', .04),
  door: () => tone(140, .45, 'triangle', .08, 60),
  pop: () => { noise(.35, .22, 900); tone(220, .3, 'square', .05, 40); },
  splat: () => noise(.15, .16, 500),
  drown: () => tone(520, .25, 'sine', .06, 140),
  land: () => gap('land', 60, () => tone(180, .05, 'triangle', .05, 90)),
  dig: () => gap('dig', 110, () => noise(.05, .07, 1400)),
  saved: () => { tone(784, .06, 'square', .03); tone(1175, .09, 'square', .03, 0, .05); },
  goal: () => [784, 988, 1319].forEach((f, i) => tone(f, .12, 'square', .045, 0, i * .08)),
  brick: () => tone(1500, .02, 'square', .012),
  warn: () => tone(520, .06, 'square', .035),
  hurry: () => tone(1040, .04, 'square', .03),
  nuke: () => tone(300, .6, 'sawtooth', .05, 1200),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, 'square', .05, 0, i * .12)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, .2, 'triangle', .06, 0, i * .15)),
};

/* ---- music: a two-bar loop (data/music.json), queued a moment ahead from the frame loop ----
   Because the frame loop drives it, it stops by itself in menus, when paused and in hidden tabs. */
let step = 0, nextAt = 0;
export function playMusic(song, theme) {
  if (!musicVol || !AC || AC.state !== 'running') return;
  const beat = 60 / song.bpm / 4, hz = n => (song.roots[theme] || 110) * 2 ** (n / 12);
  if (nextAt < AC.currentTime) nextAt = AC.currentTime + 0.05;
  while (nextAt < AC.currentTime + 0.2) {
    const b = song.bass[step % song.bass.length], l = song.lead[step % song.lead.length];
    if (b !== null) note(mus, nextAt, hz(b), beat * 2.2, 'triangle', .07);
    if (l !== null && (step >> 5) % 4 !== 3) note(mus, nextAt, hz(l), beat * 1.6, 'square', .012);   // lead rests every fourth loop
    if (song.tick[step % song.tick.length]) hiss(mus, nextAt, .03, .02, 5000);
    step++; nextAt += beat;
  }
}
