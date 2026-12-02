# ToonKatha

A phone and tablet app where a child's own characters star in short interactive cartoons, narrated in Hindi and English. It's a web app (Vite, Preact, TypeScript, and later PixiJS), wrapped for Android with Capacitor. Everything runs on the device. There's no backend, and no data leaves the phone.

This file has the developer details. The overview is in the main [README](../README.md), and progress, one day at a time, is in [PROGRESS.md](../PROGRESS.md).

## The separate environment

This project is kept apart from everything else on the computer:

- **Packages:** every package installs into `node_modules` in this folder. Nothing is installed globally.
- **npm cache:** `.npmrc` keeps npm's download cache in `.npm-cache` in this folder, saves exact versions, and refuses a Node version that's too old.
- **Test browser:** Playwright's Chromium is downloaded into `node_modules/playwright-core/.local-browsers`, not into the shared folder in your user profile. The npm scripts set `PLAYWRIGHT_BROWSERS_PATH=0` to do this. Always use `npm run setup:browsers` and `npm run test:e2e`, not plain `npx playwright ...`.
- **Shared with the computer:** only Node and Git.

To start fresh, delete `node_modules` and `.npm-cache`, then run `npm ci` and `npm run setup:browsers`. To remove the environment completely, delete those two folders.

## First-time setup

Run these in PowerShell:

```powershell
cd toonkatha
```

```powershell
npm ci
```

```powershell
npm run setup:browsers
```

## Commands

Run these inside this folder.

| Command                                  | What it does                                                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                 | Install the exact pinned packages from `package-lock.json`.                                                                           |
| `npm install`                            | Install after adding a package (saved with an exact version).                                                                         |
| `npm run setup:browsers`                 | Download Playwright's Chromium into this folder (once).                                                                               |
| `npm run dev`                            | Start the app at http://localhost:5173.                                                                                               |
| `npm run typecheck`                      | Check TypeScript types.                                                                                                               |
| `npm run lint`                           | Check code style (ESLint and Prettier).                                                                                               |
| `npm run format`                         | Fix formatting with Prettier.                                                                                                         |
| `npm test`                               | Run the unit tests (Vitest).                                                                                                          |
| `npm run test:e2e`                       | Run the screen tests (Playwright, phone and tablet in landscape).                                                                     |
| `npm run validate:library`               | Check the story library (placeholder until Day 22).                                                                                   |
| `npm run build`                          | Build the website into `dist`.                                                                                                        |
| `npm run preview`                        | Serve the built `dist` folder locally.                                                                                                |
| `npm run test:e2e -- --update-snapshots` | Save new reference screenshots after a deliberate visual change. Look at the new images in `tests/e2e/*-snapshots` before committing. |
| `npx cap sync android`                   | Copy the latest build into the Android app (from Day 18).                                                                             |
| `npx cap run android`                    | Install and start the app on the connected phone (from Day 18).                                                                       |
| `npx cap open android`                   | Open the Android project in Android Studio (from Day 18).                                                                             |

## Versions

Tools on the computer (used on Day 1):

| Tool | Version                          |
| ---- | -------------------------------- |
| Node | 24.20.0 (needs 22.12.0 or newer) |
| npm  | 11.19.0                          |
| Git  | 2.56.0.windows.3                 |

Packages (pinned exactly in `package.json`). This table must match `package.json`.

| Package                   | Version | Type | Used for                                                                                                                    |
| ------------------------- | ------- | ---- | --------------------------------------------------------------------------------------------------------------------------- |
| `preact`                  | 11.2.0  | app  | UI components                                                                                                               |
| `zod`                     | 4.6.7   | app  | Checking data formats (added Day 2)                                                                                         |
| `pixi.js`                 | 8.23.0  | app  | Drawing the cartoon stage with WebGL (Day 4)                                                                                |
| `delaunator`              | 5.1.0   | app  | Triangulating character meshes (Day 6). Brings in `robust-predicates` 3.0.3.                                                |
| `@kninnug/constrainautor` | 4.1.0   | app  | Keeps the outline's sides as triangle sides (Day 7). Its types are replaced by `src/types/constrainautor.d.ts` (see below). |
| `vite`                    | 8.4.0   | dev  | Dev server and build                                                                                                        |
| `@preact/preset-vite`     | 2.10.6  | dev  | Preact support in Vite                                                                                                      |
| `typescript`              | 6.0.3   | dev  | Types                                                                                                                       |
| `vitest`                  | 5.1.2   | dev  | Unit tests                                                                                                                  |
| `jsdom`                   | 31.0.1  | dev  | Browser-like page for unit tests                                                                                            |
| `@playwright/test`        | 1.65.1  | dev  | Screen tests (Chromium build 1255)                                                                                          |
| `eslint`                  | 10.15.0 | dev  | Code checks                                                                                                                 |
| `@eslint/js`              | 10.0.1  | dev  | ESLint's recommended rules                                                                                                  |
| `typescript-eslint`       | 8.74.0  | dev  | ESLint for TypeScript                                                                                                       |
| `eslint-config-prettier`  | 10.1.8  | dev  | Turns off ESLint rules that clash with Prettier                                                                             |
| `prettier`                | 3.10.1  | dev  | Formatting                                                                                                                  |
| `globals`                 | 17.14.0 | dev  | Browser and Node globals for ESLint                                                                                         |
| `cross-env`               | 10.1.0  | dev  | Sets `PLAYWRIGHT_BROWSERS_PATH` on Windows                                                                                  |
| `@types/node`             | 24.19.4 | dev  | Node types for config files                                                                                                 |

TypeScript is on 6.0.3, not 7.x, because `typescript-eslint` 8.74.0 supports TypeScript below 6.1 only.

`@kninnug/constrainautor` ships its TypeScript source as its types, and that source fails this project's strict checks. `tsconfig.json` points TypeScript at a small declaration in `src/types/constrainautor.d.ts` instead, which covers only the parts the app uses. Vite still bundles the real package.

Only the `app` packages (`preact`, `zod`, `pixi.js`, `delaunator` and `@kninnug/constrainautor`) go into the app bundle. None of the packages make network requests from the app. PixiJS only fetches files the app asks it to load, and a screen test checks that the stage makes no requests outside the app.

## Folders

| Folder           | What goes there                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `src/formats`    | Data formats (zod schemas and their TypeScript types)                                    |
| `src/engine`     | Stage, puppets, moves, timeline, camera, audio                                           |
| `src/story`      | Story patterns, generator, checker, grammar                                              |
| `src/ui`         | Screens and components                                                                   |
| `src/storage`    | Saving on the device (IndexedDB)                                                         |
| `assets`         | Art and sound, listed in `assets/manifest.json`. Served as-is and copied into the build. |
| `test-assets`    | Test photos that you add yourself                                                        |
| `tests/unit`     | Vitest unit tests                                                                        |
| `tests/e2e`      | Playwright screen tests                                                                  |
| `tests/fixtures` | Sample files used by the tests                                                           |
| `scripts`        | Command-line tools (library validator, export and import)                                |

## Rules the tools enforce

- **All randomness goes through `src/random.ts`.** ESLint fails if `Math.random`, `crypto.getRandomValues`, `crypto.randomUUID`, `crypto.randomBytes` or `crypto.randomInt` is used anywhere else. Seeded randomness is what lets the same seed always give the same episode.
- **Screen tests run one browser at a time.** The stage uses WebGL, which the test browser draws in software on the CPU. Several browsers at once starve each other and time out. This is set with `workers: 1` in `playwright.config.ts`.
- **Reference screenshots belong to one operating system.** They're saved as `*-win32.png`. On another system, Playwright would need its own set.
- **Screen tests give the stage extra time.** The test browser draws WebGL in software, at about 5 to 15 frames a second, and a full phone screenshot takes 3 to 5 seconds. So screenshots get 20 seconds and resizing gets 15. The pixel comparisons are as strict as before. Real phones draw with their GPU and are much faster.
- **Every file in the manifest must exist, and SVG art must be self-contained.** Unit tests check that each SVG part:
  - has exactly the size the manifest gives
  - loads no other files and runs no scripts

## Replacing placeholder art

All art goes through `assets/manifest.json`. To replace a character's placeholder art, there are no code changes:

1. Put the new SVG files in `assets/characters/<name>/`, one per part: `head`, `body`, `arm-left`, `arm-right`, `leg-left`, `leg-right`, `tail`. Only `head` and `body` are required.
2. In the manifest, for each part, update these fields (in the character's own coordinates, 300 × 420 for the placeholders, with the feet at the bottom middle):
   - `path`
   - `size`: the SVG's width and height
   - `position`: the top-left corner in the character
   - `pivot`: the joint the part turns around, such as a shoulder for an arm
   - `z`: the drawing order, lower first
3. Run `npm test`. It catches missing files, wrong sizes and parts that stick out or have their pivot outside the part.

**Drawing rule for arms, legs and tails:** let them overlap the body only where they join it (the shoulder, the hip, the base of the tail), with a small gap of at least 2 units along the rest of their length. The parts are merged into one picture before they become a mesh. An arm drawn over the side of the body becomes part of the body, and it can't lift without pulling the body's side along. The placeholder arms hang slightly outward for this reason. 4. Run `npm run test:e2e -- --update-snapshots`. Look at the new screenshots in `tests/e2e/stage.spec.ts-snapshots` before committing.

## 3D test (this branch only)

The `spike-3d` branch has a separate 3D test page, at http://localhost:5173/3d.html. It adds `three` 0.187.0 and `@types/three` 0.187.0, and a `npm run dev:phone` command for opening the page on a phone. See `SPIKE-3D.md` for how to see it and what was found, and `ART-3D-CHECKLIST.md` for what a 3D character file needs. Your own test files go in `test-assets/`, which is never committed.

## Trying the stage

`npm run dev` shows the stage with the forest background and the two placeholder characters, Gajju the elephant and Mishti the cat. To see the other placeholder backgrounds, add `?bg=` to the address:

- http://localhost:5173/?bg=forest
- http://localhost:5173/?bg=river
- http://localhost:5173/?bg=night-sky

The stage only works in landscape. Turn the phone sideways, or make the browser window wider than it is tall. A "please turn your phone" screen comes on Day 17.

### The mesh debug view

Characters are drawn as triangle meshes, so they can bend later. To see the triangles, open http://localhost:5173/?debug=mesh. You can combine it with a background, as in `?debug=mesh&bg=river`. The view shows:

- **The triangles:** red lines over each character, with the mesh points in blue.
- **A report panel, with these numbers for each character:**
  - triangles and points
  - drawing pixels that no triangle covers (must be 0)
  - flat, flipped or overlapping triangles (must be 0)
  - how much the mesh drawing differs from the original parts (must be under 1%)

The panel says "pass" or "FAIL".

The debug view also shows each character's **pins**: yellow circles on the joints, with the root pin at the hips in orange, joined by dark bone lines. Drag a pin with the mouse or a finger:

- **The root pin** moves the whole character.
- **Any other pin** turns its bone around the pin above it, carrying everything below it along, and the mesh bends with it.

A drag stops at the furthest point that keeps every triangle the right way round and at least 10% of its size. The panel shows when a drag was stopped short. Reload the page to go back to the rest pose.
