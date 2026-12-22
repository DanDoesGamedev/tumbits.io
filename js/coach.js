// Tutorial steps for one level (rows in data/coach.json). No DOM: the page shows what now() returns.
//
//   say    the tip
//   pick   skill id: point at its button, freeze the level until it is picked
//   give   skill id: point at a Tumbit, freeze the level until it has the job
//            at    wait for one to walk past x       times  how many need it (default 1)
//            who   the last one given that skill     not    anyone but that one
//            live  true: point, but do not freeze
//   (a step whose skill has run out is skipped)
//   until  { released | saved: n } for tips that need no action
//   point  "exit" or a page element ("#btnFast")
export function createCoach(rows, S) {
  let i = 0, given = {}, lastTo = {};

  const eligible = r => S.walkers.find(w => S.canAssign(w, r.give) && w.state !== 'fall' && w.state !== 'climb'
    && (r.at === undefined || w.x >= r.at)
    && (r.who === undefined || (w.id === lastTo[r.who] && (w.state === 'walk' || w.state === 'block')))
    && (r.not === undefined || w.id !== lastTo[r.not]));

  function done(r, sel) {
    if ((r.pick || r.give) && !(S.skills[r.pick || r.give] > 0)) return true;   // none left: never freeze on it
    if (r.pick) return sel === r.pick;
    if (r.give) return (given[r.give] || 0) >= (r.need ?? 1);
    return Object.entries(r.until).every(([k, n]) => S[k] >= n);
  }

  return {
    // Tell the coach what the player did.
    gave(w, id) { given[id] = (given[id] || 0) + 1; lastTo[id] = w.id; },
    skip() { i = rows.length; },
    // The current tip, or null: { say, step, freeze, skill, target, walker }
    now(sel) {
      while (i < rows.length) {
        const r = rows[i];
        if (r.give && r.need === undefined) r.need = (r.times ? 0 : given[r.give] || 0) + (r.times || 1);
        if (!done(r, sel)) break;
        i++;
      }
      const r = rows[i];
      if (!r) return null;
      const walker = r.give ? eligible(r) : null;
      return { say: r.say, step: i, freeze: !!r.pick || (!!walker && !r.live && sel === r.give), skill: r.pick || (r.give && sel !== r.give ? r.give : null), target: r.point, walker };
    },
  };
}
// Rows are changed while they run (need), so hand each level start its own copy.
export const coachFor = (all, id, S) => createCoach(structuredClone(all[id] || []), S);
