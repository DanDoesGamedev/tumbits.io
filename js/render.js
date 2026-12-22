// Everything drawn on the level canvas. Reads the sim (S) and the view (V); changes neither.

const DIGITS = ['111101101101111','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111','111001001001001','111101111101111','111101111001111'];

export function createRenderer(canvas, { tun: TUN, themes: { steel: STEEL, brick: BRICK, themes: THEMES }, sprites: { palette: PAL, frames: FRAMES } }) {
const W = TUN.W, H = TUN.H;
let S = null;                                  // the sim, handed over by attach()
const ctx = canvas.getContext('2d');
const layer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
const terr = layer(), tctx = terr.getContext('2d'), bgc = layer(), bctx = bgc.getContext('2d');
const timg = tctx.createImageData(W, H);
let tdirty = true, onCrumb = () => {};

function mkSprite(rows, flip){
  const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
  const g = c.getContext('2d');
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++){ const ch = row[x]; if (ch === '.') continue; g.fillStyle = PAL[ch]; g.fillRect(flip ? row.length - 1 - x : x, y, 1, 1); } });
  return c;
}
const SPR = {};
for (const k in FRAMES) SPR[k] = [mkSprite(FRAMES[k], true), mkSprite(FRAMES[k], false)];
/* same sprites with a dark rim, so Tumbits stand out against dirt of any colour */
function rimmed(src){
  const c = document.createElement('canvas'); c.width = src.width + 2; c.height = src.height + 2;
  const g = c.getContext('2d');
  for (const [x, y] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(src, x, y);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = PAL.rim; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over'; g.drawImage(src, 1, 1);
  return c;
}
const RIM = {};
for (const k in SPR) RIM[k] = SPR[k].map(rimmed);
const sprite = (k, w) => RIM[k][w.dir > 0 ? 1 : 0];

const hex = h => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];
const BRICK_RGB = BRICK.map(hex), STEEL_RGB = STEEL.map(hex);
const shade = (c, k) => c.map(v => Math.min(255, Math.round(v * k)));
function paint(i, c){ const d = timg.data; d[i*4] = c[0]; d[i*4+1] = c[1]; d[i*4+2] = c[2]; d[i*4+3] = 255; }
function hash(x, y){ let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }

/* sim hook: one terrain pixel changed */
function onTerrain(i, v){
  if (v) paint(i, BRICK_RGB[(((i % W) >> 1) + (i / W | 0)) & 1]);
  else { const d = timg.data, o = i*4; onCrumb(i % W, i / W | 0, `rgb(${d[o]},${d[o+1]},${d[o+2]})`); d[o+3] = 0; }
  tdirty = true;
}
function paintTerrain(L){
  const {mask, cell} = S.terrain;
  const th = THEMES[L.theme], dirt = th.dirt.map(hex), top = th.top.map(hex);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    const i = y*W + x, v = mask[i];
    if (!v){ timg.data[i*4+3] = 0; continue; }
    if (v === 2){ const gx = x % 10, gy = y % 8; paint(i, (gx === 0 || gy === 0) ? STEEL_RGB[1] : (gx === 2 && gy === 2) ? STEEL_RGB[2] : STEEL_RGB[0]); continue; }
    if (!cell(x, y - 1)) paint(i, top[0]);
    else if (!cell(x, y - 2)) paint(i, top[1]);
    else if (!cell(x, y + 1) || !cell(x - 1, y) || !cell(x + 1, y)) paint(i, shade(dirt[2], .7));   // sides and undersides fall into shadow
    else if (hash(x >> 1, y) % 97 === 0) paint(i, shade(dirt[3], 1.3));                              // pebbles
    else paint(i, dirt[hash(x >> 1, y >> 1) & 3]);
  }
  tdirty = true;
}
function rng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/* soft light in a few hard-edged rings, to suit the pixels */
function glow(x, y, r, rgb, a){
  bctx.fillStyle = `rgba(${rgb},${a})`;
  for (let i = 1; i <= 4; i++){ const q = r * i / 4; for (let dy = -Math.floor(q * .7); dy <= q * .7; dy++){ const hw = Math.round(q * Math.sqrt(1 - (dy / (q * .7 + .01)) ** 2)); bctx.fillRect(Math.round(x - hw), Math.round(y + dy), hw * 2, 1); } }
}
function genBg(L, seed){
  const th = THEMES[L.theme], r = rng(seed * 977 + 13);
  const g = bctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]);
  bctx.fillStyle = g; bctx.fillRect(0, 0, W, H);
  bctx.fillStyle = th.far2;
  for (let i = 0; i < 9; i++){
    const cx = r() * W, rx = 30 + r() * 60, hg = 30 + r() * 70;
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++){ const hh = Math.round(hg * (1 - ((x - cx) / rx) ** 2) / 2) * 2; if (hh > 0) bctx.fillRect(x, H - hh, 1, hh); }
  }
  bctx.fillStyle = th.far;
  for (let i = 0; i < 16; i++){
    const cx = Math.floor(r() * W), len = 8 + r() * 45, w0 = 3 + r() * 5;
    for (let y = 0; y < len; y += 2){ const ww = Math.max(1, Math.round(w0 * (1 - y / len))); bctx.fillRect(cx - (ww >> 1), y, ww, 2); }
  }
  glow(L.exit.x, L.exit.y - 7, 46, '255,190,90', .05);
  for (const z of L.hazards) if (z.t === 'lava') glow(z.x + z.w / 2, z.y, z.w / 2 + 34, '255,96,30', .05);
  bctx.fillStyle = th.speck;
  for (let i = 0; i < 90; i++) bctx.fillRect(Math.floor(r() * W), Math.floor(r() * H), 1, 1);
}

function drawHazards(t){
  for (const z of S.L.hazards){
    const lava = z.t === 'lava';
    ctx.fillStyle = lava ? '#b8360f' : '#1d4aa8'; ctx.fillRect(z.x, z.y + 2, z.w, z.h - 2);
    ctx.fillStyle = lava ? '#ff6a1f' : '#3474d8'; ctx.fillRect(z.x, z.y + 2, z.w, 3);
    ctx.fillStyle = lava ? PAL.a : '#9fdcff';
    for (let x = 0; x < z.w; x++){ const s = Math.sin((x + t * (lava ? 0.4 : 0.8)) / 5); if (s > 0.2) ctx.fillRect(z.x + x, z.y + (s > 0.7 ? 0 : 1), 1, 1); }
    if (lava){ ctx.fillStyle = '#ffe08a'; for (let i = 0; i < 4; i++){ const bx = (hash(i, Math.floor(t / 9)) % z.w); ctx.fillRect(z.x + bx, z.y + 4 + (i * 3) % (z.h - 6), 1, 1); } }
  }
}
function drawEntrance(V){
  const {x, y} = S.L.entrance, open = Math.min(1, S.tick / TUN.doorTicks), top = y - 19;
  ctx.fillStyle = '#2a170f'; ctx.fillRect(x - 11, top, 23, 11);
  ctx.fillStyle = '#7a4b2b'; ctx.fillRect(x - 10, top + 1, 21, 9);
  ctx.fillStyle = '#5f3b22'; ctx.fillRect(x - 10, top + 4, 21, 1); ctx.fillRect(x - 10, top + 7, 21, 1);
  ctx.fillStyle = '#a8703f'; ctx.fillRect(x - 10, top + 1, 21, 1);
  ctx.fillStyle = PAL.a; ctx.fillRect(x - 1, top - 2, 3, 2);
  ctx.fillStyle = '#0b0705'; ctx.fillRect(x - 6, top + 10, 13, 1);
  ctx.fillStyle = '#c08a52';
  const a = open * Math.PI / 2;
  for (let i = 0; i < 6; i++){ const px = Math.round(i * Math.cos(a)), py = Math.round(i * Math.sin(a)); ctx.fillRect(x - 6 + px, top + 10 + py, 1, 1); ctx.fillRect(x + 6 - px, top + 10 + py, 1, 1); }
}
function drawExit(t){
  const {x, y} = S.L.exit, top = y - 14, outer = [4, 6, 7], inner = [3, 5];
  ctx.fillStyle = '#8a7a66'; for (let r = 0; r <= 14; r++){ const hw = r < 3 ? outer[r] : 8; ctx.fillRect(x - hw, top + r, hw * 2 + 1, 1); }
  ctx.fillStyle = '#b8a68f'; ctx.fillRect(x - 4, top, 9, 1); ctx.fillRect(x - 8, top + 3, 1, 12);
  ctx.fillStyle = '#0b0705'; for (let r = 3; r <= 14; r++){ const hw = r < 5 ? inner[r - 3] : 6; ctx.fillRect(x - hw, top + r, hw * 2 + 1, 1); }
  ctx.fillStyle = '#5a2a14'; ctx.fillRect(x - 5, y, 11, 1);
  ctx.fillStyle = '#7a3a18'; ctx.fillRect(x - 3, y - 1, 7, 1);
  for (const s of [-11, 11]){
    const f = Math.floor(t / 3 + (s > 0 ? 1 : 0)) % 3;
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(x + s, y - 7, 1, 8);
    ctx.fillStyle = f ? PAL.a : PAL.o; ctx.fillRect(x + s - (f === 2 ? 1 : 0), y - 9, 1 + (f === 2 ? 1 : 0), 2);
    ctx.fillStyle = PAL.o; ctx.fillRect(x + s, y - 10 + (f ? 0 : 1), 1, 1);
  }
}
/* little pennant that marks a spot on the ground */
function drawMark({x, y}, t){
  ctx.fillStyle = '#c3cad3'; ctx.fillRect(x, y - 13, 1, 14);
  ctx.fillStyle = PAL.o; for (let i = 0; i < 6; i++) ctx.fillRect(x + 1 + i, y - 13 + (i >> 1) + (i > 2 && Math.sin(t / 6) > 0 ? 1 : 0), 1, 5 - (i >> 1) * 2);
}
function drawDigit(n, x, y){ const g = DIGITS[n]; for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(x + i % 3, y + (i / 3 | 0), 1, 1); }
function drawWalker(w){
  const a = w.anim; let k = 'walkA', alpha = 1, oy = 0;
  switch (w.state){
    case 'walk':  k = (a >> 1) & 1 ? 'walkB' : 'walkA'; break;
    case 'fall':  k = 'fall'; break;
    case 'climb': k = (a >> 2) & 1 ? 'climbB' : 'climbA'; break;
    case 'block': k = 'block'; break;
    case 'build': k = (w.t % TUN.buildEvery) < 2 ? 'build' : 'walkA'; break;
    case 'bash':  k = (a >> 1) & 1 ? 'bashB' : 'bashA'; break;
    case 'mine':  k = (a >> 1) & 1 ? 'mineB' : 'mineA'; break;
    case 'dig':   k = (a >> 1) & 1 ? 'digB' : 'digA'; break;
    case 'exit':  alpha = 1 - w.t / TUN.exitTicks; oy = -(w.t >> 1); break;
    case 'splat': k = 'splat'; alpha = 1 - w.t / TUN.dieTicks; break;
    case 'drown': k = 'fall'; alpha = 1 - w.t / TUN.dieTicks; break;
  }
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.drawImage(sprite(k, w), w.x - 4, w.y - 8 + oy);
  ctx.globalAlpha = 1;
  if (w.floating){
    ctx.fillStyle = PAL.s; ctx.fillRect(w.x, w.y - 8, 1, 1);
    ctx.fillStyle = PAL.l;
    if ((a >> 1) & 1){ ctx.fillRect(w.x - 3, w.y - 9, 3, 1); ctx.fillRect(w.x + 1, w.y - 9, 3, 1); }
    else { ctx.fillRect(w.x - 1, w.y - 10, 3, 1); ctx.fillRect(w.x, w.y - 9, 1, 1); }
  }
  const warn = w.state === 'build' && w.n >= TUN.bricks - TUN.brickWarn;
  if ((w.fuse > 0 || warn) && (a >> 1) & 1){ ctx.fillStyle = PAL.r; ctx.fillRect(w.x, w.y - 7 + oy, 1, 1); }
  if (w.fuse > 0){ ctx.fillStyle = PAL.a; drawDigit(Math.min(9, Math.ceil(w.fuse / TUN.tickHz)), w.x - 1, w.y - 14); }
}
/* coach pointer: bobs above its target */
function drawArrow({x, y}, t){
  const top = Math.round(y - 9 + Math.sin(t / 4) * 2);
  for (const [c, g] of [['#0b0705', 1], [PAL.a, 0]]){
    ctx.fillStyle = c;
    ctx.fillRect(x - 1 - g, top - g, 3 + 2 * g, 5 + g);
    for (let i = 0; i < 4 + g; i++) ctx.fillRect(x - 3 - g + i, top + 5 - g + i, 7 + 2 * g - 2 * i, 1 + (g && !i));
  }
}
function drawBracket(w, ok){
  const x0 = w.x - 5, x1 = w.x + 5, y0 = w.y - 11, y1 = w.y + 1;
  ctx.fillStyle = ok ? PAL.a : '#8a7a66';   // grey: cannot take this job
  ctx.fillRect(x0, y0, 3, 1); ctx.fillRect(x0, y0, 1, 3); ctx.fillRect(x1 - 2, y0, 3, 1); ctx.fillRect(x1, y0, 1, 3);
  ctx.fillRect(x0, y1, 3, 1); ctx.fillRect(x0, y1 - 2, 1, 3); ctx.fillRect(x1 - 2, y1, 3, 1); ctx.fillRect(x1, y1 - 2, 1, 3);
}
function render(now, V){
  if (!S.L) return;
  const t = now / 50;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (V.shake > 0) ctx.translate(Math.round((Math.random() * 2 - 1) * V.shake), Math.round((Math.random() * 2 - 1) * V.shake));
  ctx.drawImage(bgc, 0, 0);
  drawHazards(t);
  if (tdirty){ tctx.putImageData(timg, 0, 0); tdirty = false; }
  ctx.drawImage(terr, 0, 0);
  for (const m of S.L.marks || []) drawMark(m, t);
  drawEntrance(V); drawExit(t);
  for (const w of S.walkers) drawWalker(w);
  for (const p of V.parts){ ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); }
  if (V.hover) drawBracket(V.hover, S.skills[V.sel] > 0 && S.canAssign(V.hover, V.sel));
  if (V.arrow) drawArrow(V.arrow, t);
  ctx.restore();
  if (V.paused && V.mode === 'play'){ ctx.fillStyle = 'rgba(11,7,5,.35)'; ctx.fillRect(0, 0, W, H); }
}

return {
  PAL, SPR, onTerrain, render,
  attach(sim, crumb){ S = sim; if (crumb) onCrumb = crumb; },
  levelLoaded(seed){ paintTerrain(S.L); genBg(S.L, seed); },
};
}
