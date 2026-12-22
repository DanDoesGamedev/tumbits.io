// Browser shell: loads the data, runs the sim at a fixed step, handles input, menus and saving.
import { createSim, DYING } from './sim.js';
import { createRenderer } from './render.js';
import { readProgress, openLevels } from './progress.js';
import { cleanLevel, levelProblems } from './levels.js';
import { myLevels, readDraft, decodeLevel } from './share.js';
import { coachFor } from './coach.js';
import { SFX, ac, setVolumes, playMusic } from './audio.js';

const load = f => fetch(`data/${f}.json`).then(r => { if (!r.ok) throw new Error(`data/${f}.json: ${r.status}`); return r.json(); });
const [TUN, themes, sprites, SKILLS, LEVELS, CHAPTERS, COACH, SONG] = await Promise.all(['tunables', 'themes', 'sprites', 'skills', 'levels', 'chapters', 'coach', 'music'].map(load));
const W = TUN.W, H = TUN.H, REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ================= STATE: S = the sim (rules), V = the view (menus, effects) ================= */
const cv = document.getElementById('game');
const R = createRenderer(cv, {tun: TUN, themes, sprites}), {PAL, SPR} = R;
const S = createSim({tun: TUN, skills: SKILLS}, {on: simEvent, onTerrain: R.onTerrain});
/* now and then a removed pixel flies off as a crumb */
R.attach(S, (x, y, c) => {
  SFX.dig();
  if (Math.random() < TUN.crumbChance && V.parts.length < TUN.maxParts) V.parts.push({x, y, vx:(Math.random() - .5) * 1.4, vy:-Math.random() * 1.6, life:10 + (Math.random() * 12 | 0), c, g:.16});
});
const V = {li:0, sel:'climb', mode:'menu', paused:false, fast:false, hold:false, hover:null, parts:[], shake:0, nukeArmUntil:0, arrow:null};
let coach = null;                               // tutorial for this level, if it has one

const SAVE_KEY = 'tumbits.v2', OLD_KEY = 'tumbits.v1';
const readSave = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const saved = readSave(SAVE_KEY), old = readSave(OLD_KEY);
const prog = {...readProgress(saved, old, LEVELS), opts: {sound:2, music:1, shake:!REDUCED, zoom:true, tips:true, ...(saved?.opts || (old && {zoom: old.zoom !== false, ...(old.muted && {sound:0, music:0})}))}};
const opts = prog.opts;
function saveProg(){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(prog)); } catch {} }
const applyVolumes = () => setVolumes(opts.sound, opts.music);
applyVolumes();

/* ================= EFFECTS: what each sim event looks and sounds like ================= */
function burst(x, y, n, cols, spd, grav){
  for (let i = 0; i < n; i++) V.parts.push({x, y, vx:(Math.random() - .5) * spd, vy:(Math.random() - .75) * spd, life:16 + (Math.random() * 20 | 0), c:cols[i % cols.length], g:grav});
}
function simEvent(ev, w, z){
  if (ev === 'assign') coach?.gave(w, z);
  if (ev === 'nuke') coach?.skip();
  SFX[ev]?.();
  if (ev === 'splat') burst(w.x, w.y - 2, 10, [PAL.o, PAL.d, PAL.h], 1.4, 0.15);
  else if (ev === 'pop'){ burst(w.x, w.y - 4, TUN.particles, [PAL.a, PAL.o, '#ffffff', PAL.d], 2.4, 0.12); V.shake = opts.shake ? TUN.shake * 3 : 0; }
  else if (ev === 'drown') burst(w.x, w.y, 8, z.t === 'lava' ? [PAL.a, '#ff7a2a'] : ['#9fdcff', '#ffffff'], 0.8, -0.04);
  else if (ev === 'land') burst(w.x, w.y, 4, ['#cdb79c', '#8a7a66'], 1, 0.05);
  else if (ev === 'saved'){ burst(S.L.exit.x, S.L.exit.y - 6, 6, [PAL.a, '#fff4e0'], 1.4, -0.02); if (S.saved === S.L.need) SFX.goal(); }
  else if (ev === 'assign') updateTray();
  else if (ev === 'end') finish();
}
function tick(){
  S.step();
  if (S.timeLeft <= TUN.hurrySec * TUN.tickHz && S.timeLeft % TUN.tickHz === 0 && S.timeLeft > 0) SFX.hurry();
  for (const p of V.parts){ p.x += p.vx; p.y += p.vy; p.vy += p.g; p.life--; }
  V.parts = V.parts.filter(p => p.life > 0);
  if (V.shake > 0) V.shake--;
}

/* which: a position in LEVELS, or a player-made level row */
function loadLevel(which){
  const i = typeof which === 'number' ? which : -1, L = i < 0 ? which : LEVELS[i];
  S.load(L); R.levelLoaded(i + 1);
  Object.assign(V, {li:i, paused:false, fast:false, hover:null, parts:[], shake:0, nukeArmUntil:0});
  coach = i >= 0 && opts.tips && !prog.done[L.id] && COACH[L.id] ? coachFor(COACH, L.id, S) : null;
  V.sel = coach ? null : (SKILLS.find(s => S.skills[s.id] > 0) || SKILLS[0]).id;   // the coach asks for the first pick
  updateTray();
}
const STATE_NAME = {walk:'Walker', fall:'Faller', climb:'Climber', block:'Blocker', build:'Builder', bash:'Basher', mine:'Miner', dig:'Digger', exit:'Home', splat:'Flattened', drown:'Sinking'};
function describe(w){
  const parts = [STATE_NAME[w.state]];
  if (w.climber && w.state !== 'climb') parts.push('climbs');
  if (w.floater) parts.push('floats');
  if (w.fuse > 0) parts.push('pops in ' + Math.ceil(w.fuse / TUN.tickHz));
  if (w.state === 'build') parts.push((TUN.bricks - w.n) + ' steps left');
  return parts.join(' · ');
}

/* ================= UI ================= */
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const skillsEl = $('skills'), sLevel = $('sLevel'), sOut = $('sOut'), sHome = $('sHome'), sTime = $('sTime'), sHover = $('sHover'), rateV = $('rateV');
const btnPause = $('btnPause'), btnFast = $('btnFast'), btnNuke = $('btnNuke'), btnMute = $('btnMute');
const OVS = ['ovMenu', 'ovSettings', 'ovCard', 'ovResult'];
function show(id){ for (const o of OVS) $(o).hidden = o !== id; }

function skillIcon(id){
  const c = document.createElement('canvas'); c.width = 9; c.height = 12; c.setAttribute('aria-hidden', 'true');
  const g = c.getContext('2d');
  const f = {climb:'climbA', float:'fall', bomb:'walkA', block:'block', build:'build', bash:'bashB', mine:'mineB', dig:'digA'}[id];
  g.fillStyle = '#6b4226'; g.fillRect(0, 11, 9, 1);
  if (id === 'climb'){ g.fillStyle = '#8a7a66'; g.fillRect(8, 0, 1, 12); }
  g.drawImage(SPR[f][1], 1, 3);
  if (id === 'float'){ g.fillStyle = PAL.s; g.fillRect(4, 2, 1, 1); g.fillStyle = PAL.l; g.fillRect(1, 1, 3, 1); g.fillRect(5, 1, 3, 1); g.fillRect(3, 0, 3, 1); }
  if (id === 'bomb'){ g.fillStyle = PAL.r; g.fillRect(4, 3, 1, 1); g.fillStyle = PAL.a; g.fillRect(3, 1, 1, 1); g.fillRect(5, 1, 1, 1); g.fillRect(4, 0, 1, 1); }
  return c;
}
const skillBtns = {};
SKILLS.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'sk'; b.title = s.tip;
  const key = document.createElement('span'); key.className = 'key'; key.textContent = String(i + 1);
  const ct = document.createElement('span'); ct.className = 'ct';
  const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = s.name;
  b.append(key, ct, skillIcon(s.id), nm);
  b.addEventListener('click', () => select(s.id));
  skillsEl.append(b); skillBtns[s.id] = {b, ct};
});
function updateTray(){
  for (const s of SKILLS){
    const {b, ct} = skillBtns[s.id], n = S.skills[s.id] || 0;
    ct.textContent = String(n);
    b.classList.toggle('empty', n === 0);
    b.setAttribute('aria-pressed', String(s.id === V.sel));
    b.setAttribute('aria-label', `${s.name}, ${n} left. ${s.tip}`);
  }
}
/* ================= COACH: tutorial bubble, button glow and arrow ================= */
let tipStep = -1, glowing = null;
function updateCoach(){
  const tip = V.mode === 'play' && coach ? coach.now(V.sel) : null, box = $('coach');
  box.hidden = !tip;
  const glow = !tip ? null : tip.skill ? skillBtns[tip.skill].b : tip.target?.startsWith('#') ? $(tip.target.slice(1)) : null;
  if (glow !== glowing){ glowing?.classList.remove('nudge'); glow?.classList.add('nudge'); glowing = glow; }
  V.arrow = tip?.walker ? {x: tip.walker.x, y: tip.walker.y - 12} : tip?.target === 'exit' ? {x: S.L.exit.x, y: S.L.exit.y - 17} : null;
  if (tip && tip.step !== tipStep) $('coachSay').textContent = tip.say;
  box.classList.toggle('wait', !!tip?.freeze);
  if (tip?.freeze && tip.walker && !V.frozen) keepInView(tip.walker.x);
  tipStep = tip ? tip.step : -1;
  V.frozen = !!tip?.freeze;
}
$('coachSkip').addEventListener('click', () => { coach?.skip(); if (!V.sel) select((SKILLS.find(s => S.skills[s.id] > 0) || SKILLS[0]).id); });
function toggleTips(){ opts.tips = !opts.tips; saveProg(); if (!opts.tips && coach) $('coachSkip').click(); }

function select(id){ V.sel = id; SFX.select(); updateTray(); }

function holdRepeat(btn, fn){
  let t = null, iv = null;
  const stop = () => { clearTimeout(t); clearInterval(iv); t = iv = null; };
  btn.addEventListener('pointerdown', e => { e.preventDefault(); fn(); stop(); t = setTimeout(() => { iv = setInterval(fn, 60); }, 350); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
  btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); fn(); } });
}
holdRepeat($('rateDn'), () => S.changeRate(-1));
holdRepeat($('rateUp'), () => S.changeRate(1));

function togglePause(){ if (V.mode !== 'play') return; V.paused = !V.paused; }
function toggleFast(){ if (V.mode !== 'play') return; V.fast = !V.fast; }
function pressNuke(){
  if (V.mode !== 'play' || S.nuked) return;
  const now = performance.now();
  if (now < V.nukeArmUntil){ V.nukeArmUntil = 0; S.nuke(); }
  else { V.nukeArmUntil = now + TUN.nukeConfirmMs; SFX.warn(); }
}
/* ================= SETTINGS: one list, shown in the pause menu and on the title's Settings card ================= */
const LEVEL_NAME = ['off', 'low', 'medium', 'high'], onOff = v => (v ? 'on' : 'off');
const cycle = k => { opts[k] = (opts[k] + 1) % LEVEL_NAME.length; changed(); };
const flip = k => { opts[k] = !opts[k]; changed(); };
function changed(){ saveProg(); applyVolumes(); syncMute(); SFX.select(); }
let resetAt = 0;
const SETTINGS = [
  { label: () => `Sound: ${LEVEL_NAME[opts.sound]}`, click: () => cycle('sound') },
  { label: () => `Music: ${LEVEL_NAME[opts.music]}`, click: () => cycle('music') },
  { label: () => `Screen shake: ${onOff(opts.shake)}`, click: () => flip('shake') },
  { label: () => `Tips: ${onOff(opts.tips)}`, click: toggleTips },
];
const RESET = { label: () => (performance.now() < resetAt ? 'Sure? Tap again' : 'Clear progress'), click: () => {
  if (performance.now() > resetAt){ resetAt = performance.now() + TUN.nukeConfirmMs; return; }
  resetAt = 0; prog.best = {}; prog.done = {}; saveProg(); openMenu();
} };
function openSettings(){
  const box = $('setList'); box.textContent = '';
  for (const s of [...SETTINGS, RESET]){ const b = el('button', '', s.label()); b.type = 'button'; b.addEventListener('click', () => { s.click(); b.textContent = s.label(); }); box.append(b); }
  show('ovSettings'); box.querySelector('button').focus({preventScroll:true});
}
/* the quick button silences everything, then brings back what was set before */
let before = null;
function toggleMute(){
  if (opts.sound || opts.music){ before = {sound: opts.sound, music: opts.music}; opts.sound = opts.music = 0; }
  else Object.assign(opts, before || {sound:2, music:1});
  changed();
}
function syncMute(){ const off = !opts.sound && !opts.music; btnMute.textContent = off ? 'Sound off' : 'Sound on'; btnMute.setAttribute('aria-pressed', String(off)); }
function restart(){ loadLevel(V.li < 0 ? S.L : V.li); startPlay(); }

btnPause.addEventListener('click', togglePause);
btnFast.addEventListener('click', toggleFast);
btnNuke.addEventListener('click', pressNuke);
$('btnRestart').addEventListener('click', () => { if (V.mode === 'play' || V.mode === 'result') restart(); });
btnMute.addEventListener('click', toggleMute);
$('btnSettings').addEventListener('click', openSettings);
$('setBack').addEventListener('click', openMenu);
$('btnLevels').addEventListener('click', openMenu);
$('cStart').addEventListener('click', startPlay);
$('cBack').addEventListener('click', openMenu);
$('rRetry').addEventListener('click', restart);
$('rMenu').addEventListener('click', openMenu);
$('rNext').addEventListener('click', () => openCard(V.li + 1));

function fmtTime(sec){ return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
function openMenu(){
  V.mode = 'menu'; V.hover = null;
  const list = $('lvlList'); list.textContent = '';
  const open = openLevels(LEVELS, prog, TUN.openAhead);
  for (const ch of CHAPTERS){
    const levels = LEVELS.filter(L => L.chapter === ch.id), grid = el('div', 'grid');
    const head = el('h3', 'chap', ch.name); head.append(el('span', '', `${levels.filter(L => prog.done[L.id]).length}/${levels.length}`));
    for (const L of levels){
      const i = LEVELS.indexOf(L), best = prog.best[L.id], locked = !open.has(L.id);
      const b = el('button', 'lv'); b.type = 'button'; b.disabled = locked;
      b.classList.toggle('done', !!prog.done[L.id]);
      b.append(el('span', 'n', i + 1), el('span', 't', locked ? 'Locked' : L.name),
        el('span', 'b', best != null ? best >= L.count ? 'All home ★' : `Best ${best}/${L.count}${prog.done[L.id] ? ' ✓' : ''}` : `Save ${L.need} of ${L.count}`));
      b.addEventListener('click', () => openCard(i)); grid.append(b);
    }
    list.append(head, el('p', 'small', ch.note), grid);
  }
  const mine = myLevels(), grid = el('div', 'grid');
  mine.forEach(L => {
    const b = el('button', 'lv'); b.type = 'button';
    b.append(el('span', 't', String(L?.name ?? 'Untitled').slice(0, 40)), el('span', 'b', 'Yours'));
    b.addEventListener('click', () => openCustom(L, 'Your level')); grid.append(b);
  });
  const make = el('a', 'btn', mine.length ? 'Open the editor' : 'Make a level'); make.href = 'editor.html';
  list.append(el('h3', 'chap', 'Your burrows'), el('p', 'small', 'Build a level, test it, share it as a link.'), grid, make);
  show('ovMenu'); syncLayout();
  const next = nextLevel(), first = list.querySelectorAll('.lv')[next]; if (first) first.focus({preventScroll:true});
}
/* first level not cleared yet, or the last one */
function nextLevel(){ const i = LEVELS.findIndex(L => !prog.done[L.id]); return i < 0 ? LEVELS.length - 1 : i; }
/* player-made levels: cleaned on the way in, since links can hold anything */
function openCustom(raw, from){
  const L = cleanLevel(raw, {skills: SKILLS, themes: themes.themes});
  S.load(L); const bad = levelProblems(L, S)[0];
  openCard(L);
  $('cNum').textContent = from;
  if (bad) $('cHint').textContent = `Heads up: ${bad}`;
}
function openCard(i){
  if (i >= LEVELS.length) return openMenu();
  loadLevel(i); V.mode = 'card';
  const L = S.L;
  $('cNum').textContent = `Level ${i + 1} of ${LEVELS.length}`;
  $('cName').textContent = L.name;
  $('cHint').textContent = L.hint;
  $('cGoal').textContent = `${L.need} of ${L.count} home`;
  $('cTime').textContent = fmtTime(L.time);
  const list = SKILLS.filter(s => L.skills[s.id]).map(s => `${s.name} ×${L.skills[s.id]}`);
  $('cSkills').textContent = list.length ? list.join(', ') : 'none';
  show('ovCard'); syncLayout(true); $('cStart').focus({preventScroll:true});
}
function startPlay(){ V.mode = 'play'; show(null); ac(); syncLayout(true); }
/* phone layout: .ingame hides the page furniture; .zoom doubles the level and lets it pan sideways */
function syncLayout(centre){
  const c = document.body.classList;
  c.toggle('ingame', V.mode !== 'menu'); c.toggle('zoom', opts.zoom);
  $('btnZoom').setAttribute('aria-pressed', String(opts.zoom));
  if (centre && S.L) centreOn(S.L.entrance.x);
}
function centreOn(x){ const v = $('view'); v.scrollLeft = x / W * cv.clientWidth - v.clientWidth / 2; }
function keepInView(x){ const v = $('view'), px = x / W * cv.clientWidth - v.scrollLeft; if (px < 40 || px > v.clientWidth - 40) centreOn(x); }
function toggleZoom(){
  const v = $('view'), mid = (v.scrollLeft + v.clientWidth / 2) / cv.clientWidth * W;
  opts.zoom = !opts.zoom; saveProg(); syncLayout(); centreOn(mid);
}
$('btnZoom').addEventListener('click', toggleZoom);
function finish(){
  if (V.mode !== 'play') return;
  V.mode = 'result'; V.hover = null;
  const L = S.L, win = S.saved >= L.need, custom = V.li < 0, last = custom || V.li === LEVELS.length - 1;
  if (!custom){
    prog.best[L.id] = Math.max(prog.best[L.id] || 0, S.saved);
    if (win) prog.done[L.id] = true;
  }
  saveProg();
  win ? SFX.win() : SFX.lose();
  $('rNum').textContent = custom ? L.name : `Level ${V.li + 1}: ${L.name}`;
  $('rEdit').hidden = !custom;
  $('rTitle').textContent = win ? (!custom && LEVELS.every(l => prog.done[l.id]) ? 'Every burrow cleared' : S.saved === L.count ? 'Everyone home' : 'Home safe') : 'Not enough made it';
  $('rBody').textContent = win ? `You needed ${L.need}.` : `You needed ${L.need}. Try giving the jobs in a different order, or a little earlier.`;
  const used = SKILLS.reduce((n, s) => n + (L.skills[s.id] || 0) - S.skills[s.id], 0);
  $('rUsed').textContent = String(used); $('rTime').textContent = fmtTime(Math.ceil(S.timeLeft / TUN.tickHz)); $('rHome').textContent = `${S.saved}/${L.count}`;
  const next = $('rNext'); next.hidden = !win || last;
  show('ovResult'); (win && !last ? next : $('rRetry')).focus({preventScroll:true});
}

/* pointer: hover + assign */
let ptr = null;
function toLogical(e){ const r = cv.getBoundingClientRect(); return {x:Math.floor((e.clientX - r.left) / r.width * W), y:Math.floor((e.clientY - r.top) / r.height * H)}; }
cv.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') ptr = toLogical(e); });
cv.addEventListener('pointerleave', () => { ptr = null; });
/* fingers are wider than Tumbits: on touch the catch radius is never under touchPickPx on screen */
const touchR = () => Math.max(TUN.pickR, TUN.touchPickPx * W / cv.getBoundingClientRect().width);
let touched = null;
cv.addEventListener('pointerdown', e => {
  if (V.mode !== 'play') return;
  const p = toLogical(e);
  if (e.pointerType === 'touch'){ touched = S.pick(p.x, p.y, V.sel, touchR()); return; }  // may be a pan: wait for the click
  ptr = p;
  const w = S.pick(p.x, p.y, V.sel);
  if (w) S.assign(w, V.sel);
});
cv.addEventListener('click', e => {
  if (e.pointerType !== 'touch' || V.mode !== 'play') return;
  const p = toLogical(e);
  const w = touched && S.canAssign(touched, V.sel) ? touched : S.pick(p.x, p.y, V.sel, touchR());
  touched = null; if (w) S.assign(w, V.sel);
});

addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
  const k = e.key;
  if (k === 'm' || k === 'M') return toggleMute();
  if (V.mode === 'card' && k === 'Enter') return startPlay();
  if (V.mode !== 'play') return;
  if (k >= '1' && k <= '8') select(SKILLS[+k - 1].id);
  else if (k === ' ' || k === 'p' || k === 'P'){ e.preventDefault(); togglePause(); }
  else if (k === 'f' || k === 'F') toggleFast();
  else if (k === 'r' || k === 'R') restart();
  else if (k === 'n' || k === 'N') pressNuke();
  else if (k === '-' || k === '_') S.changeRate(-1);
  else if (k === '+' || k === '=') S.changeRate(1);
});

/* HUD: only touch the DOM when a value changes */
const hudCache = new Map();
function setText(el, v){ if (hudCache.get(el) !== v){ hudCache.set(el, v); el.textContent = v; } }
function updateHud(now){
  if (!S.L) return;
  setText(sLevel, V.li < 0 ? 'Custom' : String(V.li + 1));
  setText(sOut, String(S.walkers.filter(w => !DYING.has(w.state)).length));
  setText(sHome, `${S.saved}/${S.L.need}`);
  sHome.classList.toggle('met', S.saved >= S.L.need);
  setText(sTime, fmtTime(Math.ceil(S.timeLeft / TUN.tickHz)));
  sTime.classList.toggle('low', V.mode === 'play' && S.timeLeft <= TUN.hurrySec * TUN.tickHz);
  setText(rateV, String(S.rate));
  setText(sHover, V.hover ? describe(V.hover) : 'nobody');
  const armed = now < V.nukeArmUntil;
  setText(btnNuke, armed ? 'Sure? Again' : 'Pop all');
  btnNuke.classList.toggle('armed', armed);
  btnNuke.disabled = S.nuked;
  setText(btnPause, V.paused ? 'Resume' : 'Pause');
  btnPause.setAttribute('aria-pressed', String(V.paused));
  btnFast.setAttribute('aria-pressed', String(V.fast));
}

/* main loop: fixed-step simulation, render every frame */
let last = performance.now(), acc = 0;
function frame(now){
  const dt = Math.min(250, now - last); last = now;
  updateCoach();
  if (V.mode === 'play' && !V.paused) playMusic(SONG, S.L.theme);
  if (V.mode === 'play' && !V.paused && !V.hold && !V.frozen){
    acc += dt * (V.fast ? TUN.fastMult : 1);
    const step = 1000 / TUN.tickHz; let n = 0;
    while (acc >= step && n < TUN.maxTicksPerFrame && V.mode === 'play'){ tick(); acc -= step; n++; updateCoach(); if (V.frozen) break; }
    if (n >= TUN.maxTicksPerFrame) acc = 0;
  } else acc = 0;
  V.hover = (ptr && V.mode === 'play') ? S.pick(ptr.x, ptr.y, V.sel) : null;
  R.render(now, V); updateHud(now);
  requestAnimationFrame(frame);
}

/* test hook (harmless in production) */
window.__tumbits = {S, V, LEVELS, start(i){ loadLevel(i); V.mode = 'play'; show(null); }, tick(n = 1){ for (let i = 0; i < n && V.mode === 'play'; i++) tick(); }, hold(v){ V.hold = v; }};

window.DDGDMenu?.setup({
  playing: () => V.mode !== 'menu',
  toTitle: openMenu,
  settings: SETTINGS,
});

syncMute();
loadLevel(nextLevel());
openMenu();
/* arriving from the editor (?play=draft) or a shared link (#level=...) */
const shared = () => location.hash.startsWith('#level=') && decodeLevel(location.hash.slice(7));
if (location.search === '?play=draft' && readDraft()) openCustom(readDraft(), 'Test run');
else if (shared()) openCustom(shared(), 'A level someone made');
addEventListener('hashchange', () => { if (shared()) openCustom(shared(), 'A level someone made'); });
requestAnimationFrame(frame);
