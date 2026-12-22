// The rules of Tumbits, with no DOM, sound, drawing or randomness: the browser game,
// the level editor's check and the Node difficulty sim all run this same file.
import { createTerrain, DIRT, STEEL, BRICK } from './terrain.js';

export const DYING = new Set(['exit', 'splat', 'drown']);
const JOBABLE = new Set(['walk', 'build', 'bash', 'mine', 'dig']);

// on(event, walker) reports what happened, for sound and particles:
// land door brick warn assign nope nuke pop splat drown saved end
export function createSim({ tun: TUN, skills: SKILLS }, { on = () => {}, onTerrain } = {}) {
  const { W, H } = TUN;
  const terrain = createTerrain(W, H, { onChange: onTerrain });
  const { cell, solid, clear } = terrain;
  const skillBy = Object.fromEntries(SKILLS.map(s => [s.id, s]));
  let nextId = 1;

  const S = {
    L: null, walkers: [], skills: {}, terrain, skillBy,
    released: 0, saved: 0, dead: 0, tick: 0, timeLeft: 0, rate: 50, releaseCd: 1, nuked: false, endT: 0, over: false,
    load, step, canAssign, assign, pick, nuke, changeRate,
    get won() { return S.saved >= S.L.need; },
  };

  function load(L) {
    terrain.stamp(L.shapes);
    nextId = 1;
    Object.assign(S, {
      L, walkers: [], released: 0, saved: 0, dead: 0, tick: 0, timeLeft: L.time * TUN.tickHz,
      rate: L.rate, releaseCd: 1, nuked: false, endT: 0, over: false,
    });
    for (const s of SKILLS) S.skills[s.id] = L.skills[s.id] || 0;
  }

  const relInt = () => Math.max(TUN.releaseMin, Math.round(TUN.releaseBase - S.rate * TUN.releaseScale));
  function changeRate(d) {
    S.rate = Math.max(S.L.rate, Math.min(TUN.rateMax, S.rate + d));
    if (S.releaseCd > relInt()) S.releaseCd = relInt();
  }

  /* ---- walkers ---- */
  function spawn(x, y) {
    S.walkers.push({
      id: nextId++, x, y, dir: 1, state: 'fall', climber: false, floater: false, fuse: -1,
      t: 0, n: 0, anim: 0, fallDist: 0, floating: false, alive: true,
    });
  }
  function setState(w, s) { w.state = s; w.t = 0; w.n = 0; }
  function toFall(w) { setState(w, 'fall'); w.fallDist = 0; }
  function die(w) { w.alive = false; S.dead++; }
  const every = (w, n) => w.t % n === 0;
  const atExit = w => Math.abs(w.x - S.L.exit.x) <= TUN.exitR && Math.abs(w.y - S.L.exit.y) <= 3;
  function inHazard(x, y) { for (const z of S.L.hazards) if (x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) return z; return null; }
  function blockedBy(w, nx) {
    for (const b of S.walkers) {
      if (b === w || !b.alive || b.state !== 'block') continue;
      if (Math.abs(b.y - w.y) >= TUN.bodyH) continue;
      if (Math.sign(b.x - w.x) === w.dir && Math.abs(nx - b.x) <= TUN.blockR) return true;
    }
    return false;
  }
  // After moving sideways: step down small drops, or start falling. Returns true if now falling.
  function settle(w) {
    let d = 0; while (d <= TUN.stepDown && !solid(w.x, w.y + 1 + d)) d++;
    if (d > TUN.stepDown) { toFall(w); return true; }
    w.y += d; return false;
  }

  /* ---- one function per state ---- */
  function stepWalk(w) {
    if (atExit(w)) return setState(w, 'exit');
    const nx = w.x + w.dir;
    if (nx < 0 || nx >= W || blockedBy(w, nx)) { w.dir = -w.dir; return; }
    if (solid(nx, w.y)) {
      let up = 0; for (let k = 1; k <= TUN.stepUp; k++) if (!solid(nx, w.y - k)) { up = k; break; }
      if (!up) { if (w.climber) setState(w, 'climb'); else w.dir = -w.dir; return; }
      w.x = nx; w.y -= up;
    } else {
      w.x = nx; if (settle(w)) return;
    }
    if (atExit(w)) setState(w, 'exit');
  }
  function land(w) {
    const hard = w.fallDist > TUN.maxFall && !w.floating, far = w.fallDist;
    w.floating = false; w.fallDist = 0;
    if (hard) { setState(w, 'splat'); w.fuse = -1; on('splat', w); }
    else { setState(w, 'walk'); if (far > TUN.bodyH) on('land', w); }
  }
  function stepFall(w) {
    const spd = w.floating ? TUN.floatSpeed : TUN.fallSpeed;
    for (let i = 0; i < spd; i++) {
      if (solid(w.x, w.y + 1)) return land(w);
      w.y++; w.fallDist++;
      if (w.y >= H) return die(w);
      if (w.floater && !w.floating && w.fallDist >= TUN.floatOpenAt) { w.floating = true; break; }
    }
  }
  function stepClimb(w) {
    if (solid(w.x, w.y - TUN.bodyH)) { w.dir = -w.dir; toFall(w); return; }
    w.y--;
    if (!solid(w.x + w.dir, w.y)) { w.x += w.dir; setState(w, 'walk'); }
  }
  function stepBuild(w) {
    for (let i = 0; i < TUN.brickW; i++) terrain.set(w.x + w.dir * i, w.y, BRICK);
    w.n++;
    on(w.n === TUN.bricks - TUN.brickWarn + 1 ? 'warn' : 'brick', w);
    const nx = w.x + w.dir * 2, ny = w.y - 1;
    if (nx < 0 || nx >= W || solid(w.x + w.dir, ny) || solid(nx, ny) || solid(nx, ny - TUN.bodyH + 1)) { setState(w, 'walk'); return; }
    w.x = nx; w.y = ny;
    if (w.n >= TUN.bricks) setState(w, 'walk');
  }
  function stepBash(w) {
    const d = w.dir, top = w.y - TUN.bodyH + 1;
    for (let k = 1; k <= 3; k++) for (let y = top; y <= w.y; y++) if (cell(w.x + d * k, y) === STEEL) { w.dir = -d; setState(w, 'walk'); return; }
    let any = false;
    for (let k = 1; k <= TUN.bashReach && !any; k++) for (let y = top; y < w.y; y++) { const v = cell(w.x + d * k, y); if (v === DIRT || v === BRICK) { any = true; break; } }
    if (!any) { setState(w, 'walk'); return; }
    for (let k = 1; k <= TUN.bashW; k++) for (let y = top; y <= w.y; y++) clear(w.x + d * k, y);
    const nx = w.x + d;
    if (nx < 0 || nx >= W) { w.dir = -d; setState(w, 'walk'); return; }
    w.x = nx; settle(w);
  }
  function stepMine(w) {
    const d = w.dir, cx = w.x + d * 2, cy = w.y - 3;
    if (terrain.discHas(cx, cy, TUN.mineR, STEEL)) { setState(w, 'walk'); return; }
    terrain.clearDisc(cx, cy, TUN.mineR);
    const nx = w.x + d;
    if (nx < 0 || nx >= W) { w.dir = -d; setState(w, 'walk'); return; }
    w.x = nx; w.y += 1;
    if (w.y >= H) return die(w);
    if (!solid(w.x, w.y + 1)) settle(w);
  }
  function stepDig(w) {
    const row = w.y + 1;
    if (row >= H) return die(w);
    if (cell(w.x, row) === STEEL) { setState(w, 'walk'); return; }
    let n = 0; for (let dx = -TUN.digHalf; dx <= TUN.digHalf; dx++) n += clear(w.x + dx, row);
    if (!n) { toFall(w); return; }
    w.y = row;
  }
  function explode(w) {
    terrain.clearDisc(w.x, w.y - 4, TUN.bombR);
    die(w); on('pop', w);
  }
  const STATES = {
    walk: stepWalk,
    fall: stepFall,
    climb: w => { if (every(w, TUN.climbEvery)) stepClimb(w); },
    block: w => { if (!solid(w.x, w.y + 1)) toFall(w); },
    build: w => { if (!solid(w.x, w.y + 1)) return toFall(w); if (every(w, TUN.buildEvery)) stepBuild(w); },
    bash: w => { if (every(w, TUN.bashEvery)) stepBash(w); },
    mine: w => { if (every(w, TUN.mineEvery)) stepMine(w); },
    dig: w => { if (every(w, TUN.digEvery)) stepDig(w); },
    exit: w => { if (w.t >= TUN.exitTicks) { w.alive = false; S.saved++; on('saved', w); } },
    splat: w => { if (w.t >= TUN.dieTicks) die(w); },
    drown: w => { if (w.t % 3 === 0) w.y++; if (w.t >= TUN.dieTicks) die(w); },
  };

  /* ---- one tick (1 / tickHz seconds) ---- */
  function step() {
    if (S.over) return;
    const L = S.L; S.tick++;
    if (S.tick === 2) on('door');
    if (S.timeLeft > 0) S.timeLeft--;
    if (!S.nuked && S.released < L.count && S.tick > TUN.doorTicks && --S.releaseCd <= 0) {
      spawn(L.entrance.x, L.entrance.y); S.released++; S.releaseCd = relInt();
    }
    for (const w of S.walkers) {
      if (!w.alive) continue;
      w.t++; w.anim++;
      if (w.fuse > 0 && !DYING.has(w.state) && --w.fuse === 0) { explode(w); continue; }
      STATES[w.state](w);
      if (w.alive && !DYING.has(w.state)) {
        const z = inHazard(w.x, w.y);
        if (z) { setState(w, 'drown'); w.fuse = -1; on('drown', w, z); }
      }
    }
    S.walkers = S.walkers.filter(w => w.alive);
    const busy = S.walkers.some(w => w.state !== 'block' || w.fuse > 0);
    const done = (S.nuked || S.released >= L.count) && !busy;
    if (S.timeLeft <= 0 || done) { if (++S.endT > TUN.endDelay) { S.over = true; on('end'); } } else S.endT = 0;
  }

  /* ---- player actions ---- */
  function canAssign(w, id) {
    const s = skillBy[id];
    if (!s || !w.alive || DYING.has(w.state)) return false;
    if (s.kind === 'perk') return !w[s.flag];
    if (s.kind === 'fuse') return w.fuse < 0;
    return JOBABLE.has(w.state) && w.state !== s.state;
  }
  function assign(w, id) {
    const s = skillBy[id];
    if (!w || !s || S.skills[id] <= 0 || !canAssign(w, id)) { on('nope'); return false; }
    if (s.kind === 'perk') w[s.flag] = true;
    else if (s.kind === 'fuse') w.fuse = TUN.fuseSec * TUN.tickHz;
    else setState(w, s.state);
    S.skills[id]--; on('assign', w, id); return true;
  }
  // Nearest walker within r of a point: one that can take the skill first, else anyone.
  function pick(px, py, id, r = TUN.pickR) {
    let best = null, bd = Infinity, any = null, ad = Infinity;
    for (const w of S.walkers) {
      if (!w.alive || DYING.has(w.state)) continue;
      const dx = w.x - px, dy = w.y - 4 - py, d = dx * dx + dy * dy;
      if (d > r * r) continue;
      if (d < ad) { ad = d; any = w; }
      if (d < bd && canAssign(w, id)) { bd = d; best = w; }
    }
    return best || any;
  }
  function nuke() {
    if (S.nuked) return;
    S.nuked = true; let i = 0;
    for (const w of S.walkers) if (!DYING.has(w.state) && w.fuse < 0) { w.fuse = TUN.fuseSec * TUN.tickHz + i * TUN.nukeStagger; i++; }
    on('nuke');
  }
  return S;
}
