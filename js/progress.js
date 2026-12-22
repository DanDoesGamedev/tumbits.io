// What the player has cleared, keyed by level id so levels can be reordered or added freely.

// Level order in v1.0, when progress was saved by position.
const V1_ORDER = ['first-steps', 'dig-down', 'hold-the-line', 'mind-the-gap', 'up-and-over', 'tunnel-vision',
  'mine-shaft', 'countdown', 'float-on', 'stairway', 'underpass', 'grand-tour'];
const V1_NEED = [7, 9, 14, 12, 9, 12, 11, 10, 8, 10, 15, 17];

// v2: { best: { id: most home }, done: { id: true } } from either a v2 save or a v1 one.
export function readProgress(v2, v1, levels) {
  const p = { best: {}, done: {} };
  if (v2 && typeof v2 === 'object') { Object.assign(p.best, v2.best); Object.assign(p.done, v2.done); }
  else if (v1 && typeof v1 === 'object') {
    for (const [i, home] of Object.entries(v1.best || {})) {
      const id = V1_ORDER[i], L = levels.find(l => l.id === id);
      if (!L || !(home >= 0)) continue;
      p.best[id] = Math.min(home, L.count);
      if (home >= V1_NEED[i]) p.done[id] = true;
    }
  }
  return p;
}

// Open levels: everything played or cleared, plus the first `ahead` that are not, so one hard level never blocks the game.
export function openLevels(levels, p, ahead) {
  const open = new Set();
  for (const L of levels) { if (p.done[L.id]) { open.add(L.id); continue; } if (ahead-- > 0 || L.id in p.best) open.add(L.id); }
  return open;
}
