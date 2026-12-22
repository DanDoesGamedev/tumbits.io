// Synthesised sound effects, no audio files.
let isMuted = () => false;
export const setMuteCheck = fn => { isMuted = fn; };

let AC = null;
export function ac(){
  if (!AC){ try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
function tone(f, d, type = 'square', v = 0.05, f2 = 0, delay = 0){
  if (isMuted()) return; const a = ac(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, v, lp){
  if (isMuted()) return; const a = ac(); if (!a) return;
  const n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(); s.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
  const g = a.createGain(); g.gain.value = v;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
export const SFX = {
  select: () => tone(880, .05, 'square', .035),
  assign: () => { tone(660, .06, 'square', .045); tone(990, .08, 'square', .045, 0, .05); },
  nope:   () => tone(150, .12, 'sawtooth', .04),
  door:   () => tone(140, .45, 'triangle', .08, 60),
  pop:    () => { noise(.35, .22, 900); tone(220, .3, 'square', .05, 40); },
  splat:  () => noise(.15, .16, 500),
  drown:  () => tone(520, .25, 'sine', .06, 140),
  saved:  () => { tone(784, .06, 'square', .03); tone(1175, .09, 'square', .03, 0, .05); },
  brick:  () => tone(1500, .02, 'square', .012),
  warn:   () => tone(520, .06, 'square', .035),
  nuke:   () => tone(300, .6, 'sawtooth', .05, 1200),
  win:    () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, 'square', .05, 0, i * .12)),
  lose:   () => [392, 330, 262, 196].forEach((f, i) => tone(f, .2, 'triangle', .06, 0, i * .15))
};
