import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { data, solutions, playPlan, rateAll } from './bot.mjs';
import { createSim } from '../js/sim.js';
import { cleanLevel, levelProblems } from '../js/levels.js';
import { readProgress, openLevels } from '../js/progress.js';

const read = f => JSON.parse(fs.readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const { themes } = read('themes'), chapters = read('chapters'), plans = solutions(), { levels, skills } = data;

test('level rows are complete and within limits', () => {
  assert.equal(new Set(levels.map(L => L.id)).size, levels.length, 'ids are unique');
  for (const L of levels) {
    const { chapter, marks, ...rest } = L;
    assert.deepEqual(cleanLevel(L, { skills, themes }), { ...rest, skills: cleanLevel(L, { skills, themes }).skills }, L.id);
    assert.deepEqual(Object.keys(L.skills).filter(k => !skills.some(s => s.id === k)), [], `${L.id}: unknown skill`);
    assert.ok(chapters.some(c => c.id === chapter), `${L.id}: chapter`);
    const S = createSim(data); S.load(L);
    assert.deepEqual(levelProblems(L, S), [], L.id);
  }
});

test('every level has a solution that wins', () => {
  for (const L of levels) {
    assert.ok(plans[L.id]?.length, `${L.id} needs a row in data/solutions.json`);
    for (const plan of plans[L.id]) {
      const r = playPlan(L, plan);
      assert.ok(r.won, `${L.id}: ${r.saved} home, needs ${L.need} (step ${r.stepsDone}/${r.steps})`);
    }
  }
});

test('levels get harder within each chapter, and none is a lottery', async t => {
  const rated = await rateAll(levels, plans, 60), WOBBLE = 4;   // points a level may dip below the one before
  for (const c of chapters) {
    let top = 0;
    for (const L of levels.filter(l => l.chapter === c.id)) {
      const { score, wins } = rated[L.id];
      t.diagnostic(`${c.id} ${L.id}: ${score}`);
      assert.ok(score >= top - WOBBLE, `${L.id} scores ${score}, easier than an earlier level (${top}). Run: npm run sim`);
      assert.ok(wins[0] >= 0.8, `${L.id}: a sharp player only wins ${wins[0] * 100}%`);
      top = Math.max(top, score);
    }
  }
});

test('v1.0 saves keep their cleared levels after the reorder', () => {
  const p = readProgress(null, { unlocked: 4, best: { 0: 10, 1: 12, 2: 19, 3: 5 } }, levels);
  assert.deepEqual(p.done, { 'first-steps': true, 'dig-down': true, 'hold-the-line': true });
  assert.equal(p.best['hold-the-line'], 15, 'capped at the new crowd size');
  assert.equal(p.best['mind-the-gap'], 5);
  assert.deepEqual(readProgress({ best: { a: 1 }, done: {} }, { best: { 0: 9 } }, levels).best, { a: 1 }, 'v2 wins');
  assert.deepEqual(readProgress(null, null, levels), { best: {}, done: {} });
});

test('the first few uncleared levels are open, played ones stay open', () => {
  const L = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => ({ id }));
  assert.deepEqual([...openLevels(L, { done: { a: true, e: true }, best: { f: 2 } }, 2)], ['a', 'b', 'c', 'e', 'f']);
});

test('junk levels are made safe', () => {
  const L = cleanLevel({ name: 'x'.repeat(500), theme: '__proto__', count: 1e9, need: 99, shapes: [{ t: 'blob' }, { t: 'rect', x: 'a', w: -5 }, null], skills: { dig: 1e9, evil: 3 } }, { skills, themes });
  assert.equal(L.name.length, 40); assert.equal(L.count, 60); assert.equal(L.need, 60);
  assert.deepEqual(L.skills, { dig: 60 }); assert.equal(L.shapes.length, 1); assert.ok(Object.hasOwn(themes, L.theme));
  for (const j of [null, 5, 'hi', []]) cleanLevel(j, { skills, themes });
});
