// Destructible terrain mask: one byte per pixel, no drawing, no game rules, no imports.
// Standalone on purpose so other games (Mooks) can copy this one file.
//
//   const t = createTerrain(400, 200, { onChange: (i, v) => repaintPixel(i, v) });
//   t.stamp([{ t: 'rect', x: 0, y: 150, w: 400, h: 50 }, { t: 'cutOval', x: 200, y: 150, rx: 20, ry: 9 }]);
//   t.clearDisc(200, 150, 12);   // blast a hole, returns pixels removed; steel survives
//
// onChange(index, value) fires for single-pixel edits (clear / set), not for stamp():
// after stamp() read `mask` and repaint everything.

export const AIR = 0, DIRT = 1, STEEL = 2, BRICK = 3;

// Shape type -> material. Ovals use x, y, rx, ry (centre + radii); the rest use x, y, w, h.
const MATERIAL = { rect: DIRT, oval: DIRT, steel: STEEL, cut: AIR, cutOval: AIR };
const isOval = s => s.t === 'oval' || s.t === 'cutOval';

export function createTerrain(W, H, { onChange = () => {} } = {}) {
  const mask = new Uint8Array(W * H);
  const inside = (x, y) => x >= 0 && x < W && y >= 0 && y < H;
  const cell = (x, y) => (inside(x, y) ? mask[y * W + x] : AIR);
  const solid = (x, y) => cell(x, y) !== AIR;

  // Remove one pixel. Returns 1 if something was removed (air and steel are left alone).
  function clear(x, y) {
    if (!inside(x, y)) return 0;
    const i = y * W + x, v = mask[i];
    if (v === AIR || v === STEEL) return 0;
    mask[i] = AIR; onChange(i, AIR);
    return 1;
  }

  // Fill one empty pixel. Returns 1 if it was filled.
  function set(x, y, v = BRICK) {
    if (!inside(x, y)) return 0;
    const i = y * W + x;
    if (mask[i]) return 0;
    mask[i] = v; onChange(i, v);
    return 1;
  }

  function eachInDisc(cx, cy, r, fn) {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r * r) fn(x, y);
    }
  }
  function clearDisc(cx, cy, r) { let n = 0; eachInDisc(cx, cy, r, (x, y) => { n += clear(x, y); }); return n; }
  function discHas(cx, cy, r, v) { let hit = false; eachInDisc(cx, cy, r, (x, y) => { if (cell(x, y) === v) hit = true; }); return hit; }

  // Wipe the mask, then draw shapes in order: later shapes paint over earlier ones.
  function stamp(shapes) {
    mask.fill(AIR);
    for (const s of shapes) {
      const v = MATERIAL[s.t];
      if (v === undefined) throw new Error(`Unknown terrain shape "${s.t}"`);
      const oval = isOval(s);
      const x0 = Math.max(0, oval ? s.x - s.rx : s.x), x1 = Math.min(W - 1, oval ? s.x + s.rx : s.x + s.w - 1);
      const y0 = Math.max(0, oval ? s.y - s.ry : s.y), y1 = Math.min(H - 1, oval ? s.y + s.ry : s.y + s.h - 1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (oval) { const dx = (x - s.x) / s.rx, dy = (y - s.y) / s.ry; if (dx * dx + dy * dy > 1) continue; }
        mask[y * W + x] = v;
      }
    }
  }

  return { W, H, mask, cell, solid, clear, set, clearDisc, discHas, stamp };
}
