// Difficulty report: node scripts/sim.mjs [level-id ...] [--log]
// Plays every level's solution with a range of sloppy players and prints how hard each one is.
import { data, solutions, playPlan, rateAll, SLIPS } from './bot.mjs';

const args = process.argv.slice(2), only = args.filter(a => !a.startsWith('-')), log = args.includes('--log');
const plans = solutions(), pct = v => `${Math.round(v * 100)}%`.padStart(5);
console.log(`${'level'.padEnd(18)} score  home  jobs  mash | wins when slipping by ${SLIPS.map(s => `${s * 50}ms`).join(', ')}`);
const levels = data.levels.filter(L => !only.length || only.includes(L.id)), rated = await rateAll(levels, plans);
for (const L of levels) {
  if (!plans[L.id]) { console.log(`${L.id.padEnd(18)} no solution in data/solutions.json`); continue; }
  if (log) for (const p of plans[L.id]) console.log(playPlan(L, p, { log: console.log }));
  const d = rated[L.id];
  console.log(`${L.id.padEnd(18)} ${String(d.score).padStart(5)} ${`${d.clean.saved}/${L.need}`.padStart(6)}${d.clean.won ? ' ' : '!'} ${String(d.clean.used).padStart(3)} ${pct(d.mash)} | ${d.wins.map(pct).join(' ')}`);
}
