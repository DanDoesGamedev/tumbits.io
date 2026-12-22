// Plays levels without a browser. Used by the tests and by scripts/sim.mjs.
//
// A plan (data/solutions.json) is a list of steps, done in order. A step waits for a Tumbit that matches:
//   do     skill id
//   x      it has walked past x (in the direction it is heading)
//   dir    1 right, -1 left (default 1)
//   y      [min, max] height band
//   who    n: the same Tumbit that did step n (0 = first step)
//   not    n: anyone except the Tumbit that did step n
//   state  required state (default "walk" for jobs, anything for perks and Pop)
//   wait   ticks to wait after the previous step
//   past   x: the step only counts once someone gets past x; until then, try again (as a person would)
//   each   true: a standing order, give it to every Tumbit that matches (runs alongside the steps)
import fs from 'node:fs';
import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { createSim, DYING } from '../js/sim.js';

const read = f => JSON.parse(fs.readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
export const data = { tun: read('tunables'), skills: read('skills'), levels: read('levels') };
export const solutions = () => read('solutions');

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const PERK = new Set(['climb', 'float', 'bomb']);

// slip = how sloppy the player is: timing error in ticks (1 tick = 50 ms = 1 px of walking). 0 = perfect.
export function playPlan(level, plan, { slip = 0, seed = 1, log, quick = false } = {}) {
  const S = createSim(data), r = rng(seed);
  S.load(level);
  const steps = plan.filter(p => !p.each).map(p => ({ ...p, off: gauss(r) * slip }));
  const orders = plan.filter(p => p.each).map(p => ({ ...p, seen: new Map() }));
  const doer = [];
  let bounced = false, seen = null;
  let i = 0, last = 0, busyUntil = 0, used = 0;

  const matches = (w, p) => {
    if (!S.canAssign(w, p.do)) return false;
    const dir = p.dir ?? 1;
    if (p.x !== undefined && (w.dir !== dir || (w.x - (p.x + Math.min(0, p.off || 0) * dir)) * dir < 0)) return false;
    if (p.y && (w.y < p.y[0] || w.y > p.y[1])) return false;
    if (p.who !== undefined && w.id !== doer[p.who]) return false;
    if (p.not !== undefined && w.id === doer[p.not]) return false;
    if (p.state ? w.state !== p.state : !PERK.has(p.do) && w.state !== 'walk') return false;
    return true;
  };
  const give = (w, id) => {
    // Clicks land a little off, so in a crowd the wrong Tumbit can get the job.
    const e = Math.min(4, slip / 4);
    const t = S.pick(w.x + gauss(r) * e, w.y - 4 + gauss(r) * e, id) || w;
    if (!S.assign(t, id)) return null;
    used++; busyUntil = S.tick + (slip ? 6 : 0);
    log?.(`t${S.tick} ${id} -> #${t.id} at ${t.x},${t.y}`);
    return t;
  };

  while (!S.over) {
    S.step();
    if (quick && decided(S)) break;
    if (S.tick < busyUntil) continue;
    let p = steps[i];
    if (p?.past !== undefined && doer[i]) {
      const dir = p.dir ?? 1;
      if (S.walkers.some(w => (w.x - p.past) * dir > 0 && (!p.y || (w.y >= p.y[0] && w.y <= p.y[1])))) { i++; last = S.tick; p = steps[i]; }
      else {
        const d = S.walkers.find(w => w.id === doer[i]);
        if (d && d.dir !== dir) bounced = true;
        if (d && !bounced) p = null;   // still at it, until it bounces off
      }
    }
    if (p && S.tick >= last + (p.wait || 0) + (p.who !== undefined && p.x === undefined ? Math.abs(p.off) : 0)) {
      // Too early: they click before the spot. Too late: they saw it, but the click comes a moment after.
      let w = S.walkers.find(w => matches(w, p));
      if (w && p.off > 0 && p.x !== undefined) {
        if (!seen || seen.w !== w) { seen = { w, at: S.tick }; }
        if (S.tick < seen.at + p.off) w = null;
      }
      if (w) { seen = null; const t = give(w, p.do); if (t) { doer[i] = t.id; bounced = false; if (p.past === undefined) i++; else p.off = gauss(r) * slip; last = S.tick; continue; } }
    }
    for (const o of orders) {
      const w = S.walkers.find(w => {
        if (!matches(w, o)) return false;
        if (!o.seen.has(w.id)) o.seen.set(w.id, S.tick + Math.abs(gauss(r)) * slip);
        return S.tick >= o.seen.get(w.id);
      });
      if (w) { give(w, o.do); break; }
    }
  }
  return { won: S.won, saved: S.saved, used, stepsDone: i, steps: steps.length, ticks: S.tick, left: { ...S.skills } };
}

// True once the result can no longer change: enough are home, or too few are left.
const decided = S => S.won || S.saved + S.walkers.length + (S.nuked ? 0 : S.L.count - S.released) < S.L.need;

// Button masher: random skill on a random Tumbit every second or so.
export function playRandom(level, seed) {
  const S = createSim(data), r = rng(seed);
  S.load(level);
  let next = 40;
  while (!S.over) {
    S.step();
    if (decided(S)) break;
    if (S.tick < next) continue;
    next = S.tick + 10 + r() * 60;
    const ids = Object.keys(S.skills).filter(k => S.skills[k] > 0), ws = S.walkers.filter(w => !DYING.has(w.state));
    if (ids.length && ws.length) S.assign(ws[r() * ws.length | 0], ids[r() * ids.length | 0]);
  }
  return S.won;
}

export const SLIPS = [3, 6, 10, 15, 22];   // sharp player ... very sloppy player

// Difficulty 0-100. Half is how often mistakes lose the level; the rest is how much there is to do and know.
export function rate(level, plans, runs = 60) {
  const best = plans.map(plan => {
    const clean = playPlan(level, plan);
    const wins = SLIPS.map((slip, k) => { let n = 0; for (let s = 0; s < runs; s++) if (playPlan(level, plan, { slip, seed: s * 31 + k + 1, quick: true }).won) n++; return n / runs; });
    const forgiving = wins.reduce((a, b) => a + b) / wins.length;
    const kinds = new Set(plan.map(p => p.do)).size;
    const score = 50 * (1 - forgiving) + 25 * Math.min(1, clean.used / 14) + 15 * Math.min(1, kinds / 5);
    return { score, forgiving, wins, clean, kinds, plan };
  }).sort((a, b) => a.score - b.score)[0];
  let mash = 0; for (let s = 1; s <= runs; s++) if (playRandom(level, s)) mash++;
  mash /= runs;
  return { ...best, mash, score: Math.round(best.score + 10 * (1 - mash)) };
}

// Rate many levels at once, one worker thread per CPU. Returns { id: rating }.
export async function rateAll(levels, plans, runs) {
  const queue = levels.filter(L => plans[L.id]), out = {};
  await Promise.all(Array.from({ length: Math.min(queue.length, availableParallelism()) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL('./bot-worker.mjs', import.meta.url));
    const next = () => { const L = queue.shift(); if (L) w.postMessage({ L, plans: plans[L.id], runs }); else w.terminate().then(done); };
    w.on('message', m => { out[m.id] = m.rating; next(); }).on('error', fail);
    next();
  })));
  return out;
}
