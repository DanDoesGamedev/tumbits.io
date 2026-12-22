# Decisions (append-only)

Newest at the bottom. Never edit an old entry; add a new one that supersedes it.

| Date | Decision | Why | Supersedes |
|---|---|---|---|
| 2026-12-04 | DDGD.io template applied (specs, issue templates); gameplay `shots` block added for the hub | Repo predated the template update | |
| 2026-12-05 | `version: "1.0"` in `ddgd.json`; hub `/ddgd-version.js` shows tiny "Title v1.0" bottom-right while playing. Checked at 1440×900 and 390×844 touch: no sideways scroll, no overlap | Dan: version every game. Rule: live 1.0, wip/with repo 0.2, other 0.1 | |
| 2026-12-22 | Phone layout in play (#1): header and help hide; portrait shows a 2x level you drag sideways (Zoom button turns it off); landscape puts skills beside the level. Touch assigns on tap release so a drag pans instead, and the catch radius is at least 22px on screen. Checked at 390×844, 360×640, 844×390, 667×375 touch and 1440×900 | Landscape hid every control below the fold; Tumbits were about 6px tall in portrait | |
| 2026-12-22 | `index.html` split into `style.css`, `js/` (terrain, sim, render, audio, game) and `data/*.json`. `js/sim.js` has no DOM, so Node can run the same rules. Old and new code matched on 48 seeded runs (every level, random skills) | Template rule: content is data. Needed for the simulator, tests and level editor | |
| 2026-12-22 | Destructible terrain is `js/terrain.js`, standalone with no imports (#3). Mooks copies the file when it starts | Dan: keep it in this repo; simplest. Trade-off: later fixes are copied by hand | |
| 2026-12-22 | `CLAUDE.md`, `scripts/validate-manifest.mjs` and `deploy.yml` re-synced with the DDGD.io template. Art modules not used: sprites are pixel rows in `data/sprites.json`, drawn at 1x on a 400×200 canvas | Keep in step with the template | |
| 2026-12-22 | Difficulty is measured, not guessed: `npm run sim` has a bot play each level's solution (`data/solutions.json`) with timing slips of 150-1100ms. Score 0-100 = 50 how often slips lose + 25 number of jobs + 15 kinds of job + 10 how rarely random clicking wins. Tests fail if a level is unwinnable, or scores over 4 below an earlier one in its chapter | Order and balance need a number that can be re-run. Limit: it only knows the listed solutions, not how hard they are to spot | |
| 2026-12-22 | Two chapters: Burrow school (one new job per level), then The deep. Each sorted by score | Pure difficulty order would teach jobs in a jumble | |
| 2026-12-22 | Balance: bashers start from 14px away (was 10); First steps has no skills (a stray Dig could lose it); Hold the line 15 Tumbits (was 20); Float on 8 and Up and over 8 (were 10 and 12: busywork); Countdown wall thinner, flag marks the start point; Mind the gap needs 2 stairs (was 3); Tunnel vision 6 Bashes (was 5); Grand tour pit 60px (was 70) | Sim: these levels turned on half a second of timing or a lot of repeat clicks | |
| 2026-12-22 | Saves are keyed by level id (`tumbits.v2`); v1 saves are read and converted. The first 3 uncleared levels are open (`openAhead`), and any level already played | Reordering would have scrambled progress; one hard level should not block the rest | |
