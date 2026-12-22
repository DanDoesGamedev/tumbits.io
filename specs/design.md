# Tumbits — Design

> **One line:** Give each burrower a job and steer the crowd home.

| Status | Size | Players | Stack | Based on |
|---|---|---|---|---|
| live | shipped, v1.1 | solo | Vanilla JS modules + canvas, no build step | Walker puzzles (Lemmings) |

---

## 1. Core loop

```mermaid
flowchart LR
  A[Read the level] --> B[Pick a job] --> C[Tap a Tumbit] --> D[Crowd reacts] --> E{Enough home?}
  E -- not yet --> B
  E -- yes --> F[Next level]
  E -- time up or all lost --> A
```

- **Hook:** you never steer anyone. You change what one Tumbit does, and the crowd follows.
- **Fail state:** the crowd is gone or time is up with fewer home than needed.
- **Win state:** at least `need` of `count` Tumbits reach the burrow.

## 2. Rules

### Each tick (20 a second)
- The hatch releases a Tumbit every few ticks, faster at a higher rate.
- Tumbits walk 1px, step up 4px or down 3px, and turn round at anything taller.
- A fall over 52px flattens them, unless they have Float.
- Water and lava are deadly.

### Jobs

| Job | Kind | What it does |
|---|---|---|
| Climb, Float | keeps for the level | scale walls; survive long drops |
| Pop | five-second fuse | blasts a 12px hole, loses the Tumbit |
| Block | stays put | turns the others back |
| Build | 12 steps | stair, 24px along and 12px up |
| Bash, Mine, Dig | until through | tunnel ahead, at a slant, straight down |

### Edge cases
- Steel survives everything. Bashers turn round at it; miners and diggers stop.
- A basher with no dirt within 14px stops and the job is spent.
- Blockers left at the end do not count as home, and do not keep the level running.

## 3. Content as data

| File | One row is |
|---|---|
| `data/levels.json` | a level: crowd, target, hatch, burrow, jobs, shapes, hazards |
| `data/chapters.json` | a chapter heading |
| `data/coach.json` | the tutorial steps for a level |
| `data/solutions.json` | a winning plan for a level, played by the simulator and tests |
| `data/skills.json` | a job |
| `data/themes.json`, `data/sprites.json` | colours; sprite pixels |
| `data/music.json` | the music loop |
| `data/tunables.json` | every feel constant |

Shapes are painted in order, so a later `cut` makes a hole in earlier dirt.

| Code | Job |
|---|---|
| `js/terrain.js` | destructible mask, standalone (Mooks can copy it) |
| `js/sim.js` | the rules, no DOM |
| `js/game.js`, `js/render.js`, `js/audio.js` | page, drawing, sound |
| `js/coach.js` | tutorial steps |
| `js/editor.js`, `js/share.js`, `js/levels.js` | editor, links and saving, level checks |
| `scripts/bot.mjs`, `scripts/sim.mjs` | the player bot and the difficulty report |

## 4. Difficulty

`npm run sim` scores each level 0-100 by playing its solution with timing slips. Levels are sorted by score within each chapter, and the tests keep it that way.

**Limit:** the score is about execution. How hard a level is to work out needs people.

## 5. Screens

```mermaid
flowchart LR
  T[Level list] --> C[Level card] --> P[Play] --> R[Result] --> C
  T --> S[Settings]
  T --> E[Editor] --> C
```

## 6. Roadmap

| Issue | Status |
|---|---|
| #2 Two teams on one level | Needs Dan's review (labelled `human review`) |

## 7. Open questions

- [ ] Is the jump from Burrow school to The deep right for new players? → playtest
- [ ] #2: how two people share one screen, and who wins → Dan

---

Decisions go in [`decisions.md`](decisions.md) (append-only).
