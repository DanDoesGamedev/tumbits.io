// Level editor: draws straight onto a level row (the same shape as data/levels.json).
import { createSim } from './sim.js';
import { createRenderer } from './render.js';
import { cleanLevel, levelProblems, printLevel, LIMITS } from './levels.js';
import { myLevels, saveMine, deleteMine, readDraft, saveDraft, encodeLevel, decodeLevel } from './share.js';

const load = f => fetch(`data/${f}.json`).then(r => { if (!r.ok) throw new Error(`data/${f}.json: ${r.status}`); return r.json(); });
const [tun, themes, sprites, skills, LEVELS] = await Promise.all(['tunables', 'themes', 'sprites', 'skills', 'levels'].map(load));
const $ = id => document.getElementById(id), cv = $('game'), ctx = cv.getContext('2d'), W = tun.W, H = tun.H, SNAP = tun.editorSnap;
const R = createRenderer(cv, { tun, themes, sprites }), S = createSim({ tun, skills }, { onTerrain: R.onTerrain });
R.attach(S);
const clean = raw => cleanLevel(raw, { skills, themes: themes.themes });
const BLANK = { id: '', name: 'My burrow', theme: 'loam', count: 10, need: 6, rate: 40, time: 180, entrance: { x: 50, y: 110 }, exit: { x: 340, y: 149 }, skills: { dig: 2, build: 2 }, shapes: [{ t: 'rect', x: 0, y: 150, w: 400, h: 50 }], hazards: [] };
const newId = () => `my-${Date.now().toString(36)}`;

let L = clean({ ...BLANK, id: newId() }), tool = 'select', sel = null, undo = [], redo = [], drag = null;
const TOOLS = [['select', 'Select'], ['rect', 'Dirt'], ['oval', 'Mound'], ['steel', 'Steel'], ['cut', 'Hole'], ['cutOval', 'Round hole'], ['water', 'Water'], ['lava', 'Lava'], ['entrance', 'Hatch'], ['exit', 'Burrow']];
const isHazard = t => t === 'water' || t === 'lava', isOval = t => t === 'oval' || t === 'cutOval', isPoint = t => t === 'entrance' || t === 'exit';

/* ---- pieces: a selection is { list, i } for shapes and hazards, or { list: 'entrance' | 'exit' } ---- */
const piece = () => (!sel ? null : isPoint(sel.list) ? L[sel.list] : L[sel.list][sel.i]);
const boxOf = (p, list) => (isPoint(list) ? { x: p.x - 10, y: p.y - (list === 'entrance' ? 21 : 15), w: 21, h: list === 'entrance' ? 13 : 17 }
  : p.rx ? { x: p.x - p.rx, y: p.y - p.ry, w: p.rx * 2, h: p.ry * 2 } : p);
const inBox = (b, x, y, m = 0) => x >= b.x - m && x <= b.x + b.w + m && y >= b.y - m && y <= b.y + b.h + m;
function hit(x, y, m) {
  for (const list of ['entrance', 'exit']) if (inBox(boxOf(L[list], list), x, y, m)) return { list };
  for (const list of ['hazards', 'shapes']) for (let i = L[list].length - 1; i >= 0; i--) if (inBox(boxOf(L[list][i]), x, y)) return { list, i };
  return null;
}

/* ---- history ---- */
const snap = () => JSON.stringify(L);
let before = snap();
function commit() { const now = snap(); if (now === before) return; undo.push(before); if (undo.length > 100) undo.shift(); redo = []; before = now; refresh(); }
function travel(from, to) { if (!from.length) return; to.push(snap()); L = JSON.parse(from.pop()); before = snap(); sel = null; refresh(true); }
function open(raw, msg) { L = clean(raw); undo.push(before); redo = []; before = snap(); sel = null; refresh(true); if (msg) say(msg); }

/* ---- drawing ---- */
const V = { parts: [], shake: 0, hover: null, paused: false, mode: 'edit' };
function redraw() { S.load(L); R.levelLoaded(7); }
function paint(now) {
  R.render(now, V);
  const p = piece();
  if (p) {
    const b = boxOf(p, sel.list);
    ctx.strokeStyle = '#0b0705'; ctx.strokeRect(b.x - .5, b.y - .5, b.w + 1, b.h + 1);
    ctx.strokeStyle = '#ffd23f'; ctx.setLineDash([3, 3]); ctx.strokeRect(b.x - .5, b.y - .5, b.w + 1, b.h + 1); ctx.setLineDash([]);
    if (!isPoint(sel.list)) { ctx.fillStyle = '#0b0705'; ctx.fillRect(b.x + b.w - 4, b.y + b.h - 4, 8, 8); ctx.fillStyle = '#ffd23f'; ctx.fillRect(b.x + b.w - 3, b.y + b.h - 3, 6, 6); }
  }
  requestAnimationFrame(paint);
}

/* ---- pointer ---- */
const round = v => Math.round(v / SNAP) * SNAP;
function at(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
cv.addEventListener('pointerdown', e => {
  const { x, y } = at(e), m = e.pointerType === 'touch' ? 12 : 4;
  try { cv.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  if (isPoint(tool)) { sel = { list: tool }; drag = { kind: 'move', dx: 0, dy: 0 }; moveTo(x, y); return; }
  if (tool !== 'select') {
    const list = isHazard(tool) ? 'hazards' : 'shapes';
    if (L[list].length >= LIMITS[list]) return say(`That is the most ${list} a level can hold (${LIMITS[list]}).`);
    drag = { kind: 'draw', list, x: round(x), y: round(y) };
    return;
  }
  const p = piece();
  if (p && !isPoint(sel.list)) { const b = boxOf(p); if (inBox({ x: b.x + b.w - 3, y: b.y + b.h - 3, w: 6, h: 6 }, x, y, m)) { drag = { kind: 'size' }; return; } }
  sel = hit(x, y, m / 2);
  if (sel) { const q = piece(); drag = { kind: 'move', dx: x - q.x, dy: y - q.y }; }
  selFields();
});
function moveTo(x, y) { const p = piece(); p.x = round(x - drag.dx); p.y = round(y - drag.dy); redraw(); selFields(); }
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const { x, y } = at(e);
  if (drag.kind === 'move') return moveTo(x, y);
  if (drag.kind === 'size') {
    const p = piece();
    if (p.rx) { p.rx = Math.max(2, round(x - p.x)); p.ry = Math.max(2, round(y - p.y)); } else { p.w = Math.max(SNAP, round(x - p.x)); p.h = Math.max(isHazard(p.t) ? 8 : SNAP, round(y - p.y)); }
    redraw(); selFields(); return;
  }
  const x0 = Math.min(drag.x, round(x)), y0 = Math.min(drag.y, round(y)), w = Math.abs(round(x) - drag.x), h = Math.abs(round(y) - drag.y);
  if (w < SNAP || h < SNAP) return;
  const s = isOval(tool) ? { t: tool, x: x0 + (w >> 1), y: y0 + (h >> 1), rx: Math.max(1, w >> 1), ry: Math.max(1, h >> 1) } : { t: tool, x: x0, y: y0, w, h: isHazard(tool) ? Math.max(8, h) : h };
  if (!drag.made) { L[drag.list].push(s); drag.made = true; sel = { list: drag.list, i: L[drag.list].length - 1 }; } else L[drag.list][sel.i] = s;
  redraw(); selFields();
});
function drop() { if (!drag) return; drag = null; L = clean(L); commit(); refresh(); }
cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);

/* ---- actions ---- */
function remove() { if (!sel || isPoint(sel.list)) return; L[sel.list].splice(sel.i, 1); sel = null; commit(); }
function toFront() { if (!sel || isPoint(sel.list)) return; const a = L[sel.list]; a.push(...a.splice(sel.i, 1)); sel.i = a.length - 1; commit(); }
let sayT = 0;
function say(t) { $('msg').textContent = t; clearTimeout(sayT); sayT = setTimeout(() => { $('msg').textContent = help(); }, 5000); }
const help = () => ({ select: 'Tap a piece to move it. Drag its yellow corner to resize.', entrance: 'Tap where Tumbits should drop in.', exit: 'Tap where the burrow should stand.' }[tool] || `Drag on the level to draw ${TOOLS.find(t => t[0] === tool)[1].toLowerCase()}.`);
async function copy(text, done) { try { await navigator.clipboard.writeText(text); say(done); } catch { $('pasteText').value = text; $('pasteBox').showModal(); $('pasteText').select(); } }

$('undo').onclick = () => travel(undo, redo);
$('redo').onclick = () => travel(redo, undo);
$('del').onclick = remove;
$('front').onclick = toFront;
$('play').onclick = () => { saveDraft(L); location.href = './?play=draft'; };
$('save').onclick = () => { say(saveMine(L) ? `Saved "${L.name}" in this browser.` : 'This browser would not save it. Copy the JSON instead.'); openList(); };
$('drop').onclick = () => { if (!myLevels().some(m => m.id === L.id)) return say('This level is not saved here.'); if (confirm(`Delete "${L.name}" from this browser?`)) { deleteMine(L.id); openList(); say('Deleted. It is still open here if you want to save it again.'); } };
$('link').onclick = () => copy(new URL(`./#level=${encodeLevel(L)}`, location.href).href, 'Link copied. Anyone with it can play this level.');
$('copy').onclick = () => copy(printLevel(L), 'JSON copied. It fits straight into data/levels.json.');
$('paste').onclick = () => { $('pasteText').value = ''; $('pasteBox').returnValue = ''; $('pasteBox').showModal(); };
$('pasteBox').addEventListener('close', () => {
  if ($('pasteBox').returnValue !== 'ok') return;
  let raw; try { raw = JSON.parse($('pasteText').value.trim().replace(/,$/, '')); } catch { return say('That is not valid JSON, so nothing changed.'); }
  open({ ...raw, id: raw?.id?.startsWith?.('my-') ? raw.id : newId() }, 'Level opened. Undo brings back the last one.');
});
$('open').onchange = e => {
  const [kind, id] = e.target.value.split(':'); e.target.value = '';
  if (kind === 'new') open({ ...BLANK, id: newId() }, 'New level. Undo brings back the last one.');
  else if (kind === 'mine') open(myLevels().find(m => m.id === id), 'Opened. Undo brings back the last one.');
  else if (kind === 'game') { const g = LEVELS.find(l => l.id === id); open({ ...g, id: newId(), name: `${g.name} remix` }, 'Opened a copy to change as you like.'); }
};

addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select,dialog')) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? travel(redo, undo) : travel(undo, redo); return; }
  if (mod && k === 'y') { e.preventDefault(); travel(redo, undo); return; }
  if (mod) return;
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); remove(); }
  else if (k === 'escape') { sel = null; pickTool('select'); selFields(); }
  else if (sel && k.startsWith('arrow')) {
    e.preventDefault(); const p = piece(), d = e.shiftKey ? 10 : 1;
    p.x += k === 'arrowright' ? d : k === 'arrowleft' ? -d : 0; p.y += k === 'arrowdown' ? d : k === 'arrowup' ? -d : 0;
    L = clean(L); commit();
  }
});

/* ---- forms ---- */
function pickTool(t) { tool = t; for (const b of $('tools').children) b.setAttribute('aria-pressed', String(b.dataset.t === t)); $('msg').textContent = help(); }
for (const [t, name] of TOOLS) { const b = document.createElement('button'); b.type = 'button'; b.dataset.t = t; b.textContent = name; b.onclick = () => pickTool(t); $('tools').append(b); }

function field(box, label, value, on, { type = 'number', min, max, options, wide } = {}) {
  const l = document.createElement('label'), i = document.createElement(options ? 'select' : 'input');
  l.textContent = label; if (wide) l.className = 'wide';
  if (options) for (const o of options) i.append(new Option(o, o)); else { i.type = type; if (min !== undefined) { i.min = min; i.max = max; i.inputMode = 'numeric'; } if (type === 'text') i.maxLength = max; }
  i.value = value;
  i.addEventListener('change', () => { on(type === 'number' && !options ? Number(i.value) : i.value); L = clean(L); commit(); refresh(true); });
  l.append(i); box.append(l);
}
function forms() {
  const a = $('fLevel'), b = $('fSkills'); a.textContent = b.textContent = '';
  field(a, 'Name', L.name, v => { L.name = v; }, { type: 'text', max: LIMITS.name, wide: true });
  field(a, 'Hint', L.hint, v => { L.hint = v; }, { type: 'text', max: LIMITS.hint, wide: true });
  field(a, 'Look', L.theme, v => { L.theme = v; }, { options: Object.keys(themes.themes) });
  field(a, 'Tumbits', L.count, v => { L.count = v; }, { min: LIMITS.count[0], max: LIMITS.count[1] });
  field(a, 'Needed home', L.need, v => { L.need = v; }, { min: 1, max: L.count });
  field(a, 'Release rate', L.rate, v => { L.rate = v; }, { min: LIMITS.rate[0], max: LIMITS.rate[1] });
  field(a, 'Seconds', L.time, v => { L.time = v; }, { min: LIMITS.time[0], max: LIMITS.time[1] });
  for (const s of skills) field(b, s.name, L.skills[s.id] || 0, v => { L.skills[s.id] = v; }, { min: 0, max: LIMITS.skill[1] });
}
function selFields() {
  const box = $('fSel'), p = piece(); box.textContent = '';
  $('del').disabled = $('front').disabled = !p || isPoint(sel.list);
  if (!p) { const s = document.createElement('p'); s.className = 'small'; s.textContent = 'Nothing selected.'; box.append(s); return; }
  const names = { x: 'X', y: 'Y', w: 'Width', h: 'Height', rx: 'Half width', ry: 'Half height' };
  for (const k of Object.keys(names)) if (p[k] !== undefined) field(box, names[k], p[k], v => { piece()[k] = v; }, { min: -W, max: W });
}
function openList() {
  const o = $('open'); o.textContent = ''; o.append(new Option('Choose a level', ''), new Option('New empty level', 'new:'));
  const group = (label, kind, rows) => { if (!rows.length) return; const g = document.createElement('optgroup'); g.label = label; for (const r of rows) g.append(new Option(r.name, `${kind}:${r.id}`)); o.append(g); };
  group('Yours', 'mine', myLevels().filter(m => m?.id)); group('Copy a game level', 'game', LEVELS);
}

/* ---- live check: placement problems, then what happens if nobody helps ---- */
let checkT = 0;
function check() {
  const T = createSim({ tun, skills }); T.load(L);
  const out = levelProblems(L, T).map(t => ['bad', t]);
  if (!out.length) {
    while (!T.over) T.step();
    out.push(['ok', 'Hatch and burrow are placed well.']);
    out.push(T.won ? ['bad', `Too easy: ${T.saved} of ${L.count} get home with no jobs given.`] : ['ok', `With no jobs given, ${T.saved} of ${L.count} get home. Players need ${L.need}.`]);
    if (!T.won && !Object.keys(L.skills).length) out.push(['bad', 'No jobs to give, so it cannot be won.']);
  }
  $('checks').replaceChildren(...out.map(([c, t]) => { const li = document.createElement('li'); li.className = c; li.textContent = t; return li; }));
}

function refresh(all) {
  redraw(); selFields(); if (all) forms();
  $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
  saveDraft(L); clearTimeout(checkT); checkT = setTimeout(check, 200);
}

const fromLink = location.hash.startsWith('#level=') && decodeLevel(location.hash.slice(7)), draft = fromLink || readDraft();
if (draft) { L = clean({ ...draft, id: draft.id?.startsWith?.('my-') ? draft.id : newId() }); before = snap(); }
openList(); pickTool('select'); refresh(true); requestAnimationFrame(paint);
window.__editor = { get L() { return L; }, S };
