import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { data } from './bot.mjs';
import { createSim } from '../js/sim.js';
import { coachFor } from '../js/coach.js';

const all = JSON.parse(fs.readFileSync(new URL('../data/coach.json', import.meta.url)));
const level = id => data.levels.find(L => L.id === id);

// A player who does exactly what the coach says, and nothing else.
function obey(id) {
  const S = createSim(data, { on: (ev, w, skill) => { if (ev === 'assign') coach.gave(w, skill); } });
  S.load(level(id));
  const coach = coachFor(all, id, S);
  let sel = null, frozen = 0;
  while (!S.over) {
    const tip = coach.now(sel);
    if (tip?.skill) { sel = tip.skill; continue; }
    if (tip?.walker) { assert.ok(S.assign(tip.walker, sel), `${id}: "${tip.say}" points at someone who cannot do it`); continue; }
    assert.ok(!tip?.freeze || ++frozen < 5, `${id}: stuck on "${tip?.say}"`);
    S.step();
  }
  return { S, tip: coach.now(sel) };
}

test('every school level has tips, and only real levels do', () => {
  for (const L of data.levels.filter(l => l.chapter === 'school')) assert.ok(all[L.id]?.length, L.id);
  for (const id of Object.keys(all)) assert.ok(level(id), `${id} is not a level`);
});

test('tips only name skills the level hands out', () => {
  for (const [id, rows] of Object.entries(all)) for (const r of rows) {
    const s = r.pick || r.give;
    if (s) assert.ok(level(id).skills[s] >= (r.times || 1), `${id}: ${s}`);
    assert.ok(r.say.length <= 90, `${id}: tip too long for a phone: "${r.say}"`);
  }
});

// These two hand over after the first go, so obeying the tips alone is not meant to win.
const HANDS_OVER = new Set(['up-and-over', 'tunnel-vision']);
for (const id of Object.keys(all)) {
  test(`doing what the coach says on ${id} ${HANDS_OVER.has(id) ? 'gets to the last tip' : 'wins'}`, () => {
    const { S, tip } = obey(id);
    if (HANDS_OVER.has(id)) assert.ok(!tip || tip.step === all[id].length - 1, `stopped at "${tip?.say}"`);
    else assert.ok(S.won, `${S.saved} home, needs ${S.L.need}; at "${tip?.say}"`);
  });
}
