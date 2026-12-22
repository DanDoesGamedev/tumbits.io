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
