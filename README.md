# ToonKatha

A phone and tablet app where a child's own characters star in short interactive cartoons, narrated in Hindi and English. Children pick two characters (built-in ones, their own drawing, or a photo), and each episode is a short branching story where they make choices along the way.

Everything runs on the device. There's no backend, no analytics and no AI service: no data leaves the phone. Episodes come from seeded story patterns, so the same child and characters always get the same episode.

**Status: in progress.** The foundations are built and tested. The story engine, narration and Android app are still to come.

## Live demo

| Page                                                          | Link                                                                                                                         |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 2D stage (the main app so far)                                | https://kanvartanu.github.io/toonkatha/                                                                                      |
| 2D stage, other backgrounds                                   | [river](https://kanvartanu.github.io/toonkatha/?bg=river), [night sky](https://kanvartanu.github.io/toonkatha/?bg=night-sky) |
| Mesh debug view (drag the yellow pins to bend the characters) | https://kanvartanu.github.io/toonkatha/?debug=mesh                                                                           |
| 3D test page                                                  | https://kanvartanu.github.io/toonkatha/3d.html                                                                               |

The stage is landscape only. On a phone, turn it sideways. The demo is built from the `spike-3d` branch, which has the same 2D app as `master` plus the 3D test page.

## Where it's at

The app is being built day by day from a written plan. Each day ends with passing tests and a local commit. The full log is in [PROGRESS.md](PROGRESS.md).

**Done on `master` (the 2D app, Days 1 to 7)**

1. **Project setup:** Vite, Preact and TypeScript, with ESLint, Prettier, Vitest and Playwright (phone and tablet, landscape).
2. **Data formats:** zod schemas for characters, rigs, bodies, places, items, episodes, story patterns and the item bag. Each one rejects unknown fields and checks its own rules, such as every scene link pointing to a real scene.
3. **Seeded randomness:** one module for all randomness, enforced by an ESLint rule, so episodes can be reproduced exactly.
4. **The stage:** a PixiJS stage that fits any landscape screen from 4:3 tablets to 21:9 phones, with three placeholder backgrounds.
5. **Assets and characters:** an asset manifest and two placeholder characters, Gajju the elephant and Mishti the cat. Real art can replace them with no code changes.
6. **Puppet mesh I:** each character image is turned into a triangle mesh, checked for full coverage and no bad triangles.
7. **Puppet mesh II:** pins, bones and skin weights, so characters bend when you drag a pin. A drag stops before any triangle would fold.

**3D test on `spike-3d`**

A separate test of whether ToonKatha could be 3D, using Three.js. It isn't part of the app yet. It covers:

- 3D characters with walking, waving, dancing, blinking and talking
- a child's face from a photo or as a cartoon face
- a child's drawing puffed up into a soft 3D shape
- loading real rigged `.glb` characters
- building a character from a front, back and side sheet

What was found is in [SPIKE-3D.md](https://github.com/kanvartanu/toonkatha/blob/spike-3d/SPIKE-3D.md).

**Next**

- Choose between 2D and 3D, and settle the open per-part mesh question from Day 7.
- Then: the rig format, moves and timeline, the story generator and checker, Hindi and English narration, saving on the device, and the Android app (Capacitor).

## Branches

| Branch     | What's on it                                                            |
| ---------- | ----------------------------------------------------------------------- |
| `master`   | The 2D app, Days 1 to 7                                                 |
| `spike-3d` | Everything on `master`, plus the 3D test page (`3d.html`) and its tests |

## Run it locally

You need Node 22.12 or newer, and Git.

```bash
git clone https://github.com/kanvartanu/toonkatha.git
cd toonkatha
npm ci
npm run setup:browsers   # once, for the screen tests
npm run dev
```

Then open:

- http://localhost:5173 for the 2D stage (add `?bg=river`, `?bg=night-sky` or `?debug=mesh`)
- http://localhost:5173/3d.html for the 3D test page (on the `spike-3d` branch: `git switch spike-3d`)

## Tests

| Command             | What it runs                                                    |
| ------------------- | --------------------------------------------------------------- |
| `npm test`          | Unit tests (Vitest)                                             |
| `npm run test:e2e`  | Screen tests (Playwright), on a phone and a tablet in landscape |
| `npm run typecheck` | TypeScript                                                      |
| `npm run lint`      | ESLint and Prettier                                             |
| `npm run build`     | Production build into `dist`                                    |

Current results:

| Branch     | Unit tests | Screen tests |
| ---------- | ---------- | ------------ |
| `master`   | 295 passed | 20 passed    |
| `spike-3d` | 338 passed | 36 passed    |

The screen tests compare screenshots against reference images saved on Windows (`*-win32.png`). On other systems Playwright needs its own set, made with `npm run test:e2e -- --update-snapshots`.

The tests also check privacy: no page makes requests outside the app, and the 3D page blocks sending data to other servers.

## Tech

TypeScript, Preact, PixiJS (2D), Three.js (3D test), zod, Delaunator with constrained triangulation, Vite, Vitest and Playwright. Android packaging with Capacitor is planned.

## Built with AI coding agents

The code was written with AI coding agents (Claude Code and Codex), working from a written day-by-day plan. Each day the agent builds, tests and logs its work in `PROGRESS.md`.

## More docs

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): the separate environment, all commands, pinned package versions, folders, rules the tools enforce, and how to replace placeholder art
- [PROGRESS.md](PROGRESS.md): the day-by-day log, with test results and decisions
- [SPIKE-3D.md](https://github.com/kanvartanu/toonkatha/blob/spike-3d/SPIKE-3D.md) and [ART-3D-CHECKLIST.md](https://github.com/kanvartanu/toonkatha/blob/spike-3d/ART-3D-CHECKLIST.md): the 3D test (on `spike-3d`)
