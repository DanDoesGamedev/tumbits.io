# Tumbits

> Give each burrower a job and steer the crowd home.

**[▶ Play in your browser](https://dandoesgamedev.github.io/tumbits.io/)** · [Hub](https://dandoesgamedev.github.io/) · [Roadmap & issues](https://github.com/DanDoesGamedev/tumbits.io/issues)

![Tumbits gameplay](docs/screenshot.jpg)

## How it works

- A walker puzzle: hand out eight jobs to a crowd of burrowers that never stops walking.
- Guide enough of them to the burrow before time runs out.
- 22 levels in two chapters, easiest first. The first nine teach one job at a time.
- Build your own in the [level editor](https://dandoesgamedev.github.io/tumbits.io/editor.html) and share it as a link.

## At a glance

| | |
|---|---|
| **Status** | Live |
| **Players** | Solo |
| **Stack** | Vanilla JS modules + canvas, no build step |

## Development

| Need | Where |
|---|---|
| Design | `specs/design.md` |
| Decisions (append-only) | `specs/decisions.md` |
| Project rules for agents | `CLAUDE.md` |
| Hub card | `ddgd.json` (synced hourly by the hub) |

Run the tests (Node 20 or newer, nothing to install):

```bash
npm test
```

Print how hard each level is:

```bash
npm run sim
```

**Add a level:** draw it in the editor, press *Copy JSON*, paste it into `data/levels.json` with a `chapter`, add its solution to `data/solutions.json`, then run `npm test`. The test says if it can't be won or sits in the wrong place.

Static site, deployed to GitHub Pages on push to `main`.

---
Part of [DanDoesGamedev](https://dandoesgamedev.github.io/) · Built from the [DDGD.io template](https://github.com/DanDoesGamedev/DDGD.io).
