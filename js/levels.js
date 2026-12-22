// Level format: checking, cleaning and printing. Shared by the game, the editor and the tests.
export const SHAPES = ['rect', 'oval', 'steel', 'cut', 'cutOval'], HAZARDS = ['water', 'lava'];
export const LIMITS = {
  name: 40, hint: 200, shapes: 80, hazards: 12,
  count: [1, 60], rate: [1, 99], time: [20, 600], skill: [0, 60],
};
const W = 400, H = 200;
const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const text = (v, max, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d);

// Turn anything (a shared link, a pasted file) into a safe, complete level. Never throws.
export function cleanLevel(raw, { skills, themes }) {
  const r = raw && typeof raw === 'object' ? raw : {}, list = v => (Array.isArray(v) ? v : []);
  const point = (p, x, y) => ({ x: int(p?.x, 4, W - 5, x), y: int(p?.y, 4, H - 2, y) });
  const box = s => ({ t: s.t, x: int(s.x, -W, W, 0), y: int(s.y, -H, H, 0), w: int(s.w, 1, W, 10), h: int(s.h, 1, H, 10) });
  const count = int(r.count, ...LIMITS.count, 10);
  return {
    id: text(r.id, 40, 'custom').toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
    name: text(r.name, LIMITS.name, 'Untitled burrow'),
    theme: Object.hasOwn(themes, r.theme) ? r.theme : Object.keys(themes)[0],
    hint: text(r.hint, LIMITS.hint, ''),
    count, need: int(r.need, 1, count, Math.ceil(count * 0.6)), rate: int(r.rate, ...LIMITS.rate, 40), time: int(r.time, ...LIMITS.time, 180),
    entrance: point(r.entrance, 40, 100), exit: point(r.exit, 340, 149),
    skills: Object.fromEntries(skills.map(s => [s.id, int(r.skills?.[s.id], ...LIMITS.skill, 0)]).filter(([, n]) => n > 0)),
    shapes: list(r.shapes).filter(s => SHAPES.includes(s?.t)).slice(0, LIMITS.shapes).map(s => (s.t === 'oval' || s.t === 'cutOval'
      ? { t: s.t, x: int(s.x, 0, W, 0), y: int(s.y, 0, H, 0), rx: int(s.rx, 1, W / 2, 10), ry: int(s.ry, 1, H / 2, 10) } : box(s))),
    hazards: list(r.hazards).filter(z => HAZARDS.includes(z?.t)).slice(0, LIMITS.hazards).map(z => ({ ...box(z), h: int(z.h, 8, H, 20) })),
  };
}

// Problems that make a level unplayable, in plain words. `sim` must already have loaded L.
export function levelProblems(L, sim) {
  const out = [], { solid } = sim.terrain, { entrance: a, exit: b } = L;
  if (solid(a.x, a.y)) out.push('The hatch is buried. Move it into open air.');
  let drop = 0; while (a.y + drop < H && !solid(a.x, a.y + drop + 1)) drop++;
  if (a.y + drop >= H) out.push('Nothing under the hatch: Tumbits fall out of the level.');
  if (solid(b.x, b.y)) out.push('The burrow is buried. Move it up.');
  else if (![1, 2, 3, 4].some(d => solid(b.x, b.y + d))) out.push('The burrow is floating. Put ground right under it.');
  if (Math.hypot(a.x - b.x, a.y - b.y) < 25) out.push('The hatch and the burrow are too close together.');
  return out;
}

// One level as it appears in data/levels.json.
export function printLevel(L, pad = '  ') {
  const flat = v => (Array.isArray(v) ? `[${v.map(flat).join(', ')}]` : v && typeof v === 'object'
    ? `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${flat(x)}`).join(', ')}}` : JSON.stringify(v));
  const rows = [['id', 'name', 'chapter', 'theme'], ['hint'], ['count', 'need', 'rate', 'time'], ['entrance', 'exit'], ['skills'], ['shapes'], ['hazards'], ['marks']];
  const lines = rows.map(keys => keys.filter(k => L[k] !== undefined).map(k => (k === 'shapes' && L.shapes.length
    ? `"shapes": [\n${L.shapes.map(s => `${pad}    ${flat(s)}`).join(',\n')}\n${pad}  ]` : `"${k}": ${flat(L[k])}`)).join(', ')).filter(Boolean);
  return `${pad}{\n${lines.map(l => `${pad}  ${l}`).join(',\n')}\n${pad}}`;
}
