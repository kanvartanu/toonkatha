# Progress

## Day 1 - Project setup

**Status:** done (2026-11-26)

**What was built**

- **App:** a Vite, Preact and TypeScript app that shows a blank screen with the title "ToonKatha".
- **Folders:** `src/engine`, `src/story`, `src/ui`, `src/storage`, `assets`, `test-assets`, `tests/unit`, `tests/e2e` and `scripts`.
- **Code checks:** ESLint (with typescript-eslint) and Prettier, both run by `npm run lint`.
- **Unit tests:** Vitest with jsdom.
- **Screen tests:** Playwright with a phone profile (Pixel 7, landscape) and a tablet profile (Galaxy Tab S9, landscape).
- **npm scripts from section 18:** `validate:library` is a placeholder until Day 22.
- **A separate environment:** a local npm cache, exact versions, and Playwright's Chromium kept inside `node_modules`. Details are in README.md and in section 16 of the plan.
- **Docs and git:** README.md with commands and the exact versions, this file, and a git repository inside MyCode.

**Test results**

- **Typecheck:** passed.
- **Lint:** passed (ESLint and Prettier).
- **Unit tests:** 2 passed, 0 failed.
- **Screen tests:** 2 passed, 0 failed (phone and tablet).
- **Build:** passed.

**Decisions**

- **TypeScript 6.0.3, not 7.x:** typescript-eslint 8.74.0 supports TypeScript below 6.1 only.
- **Node 24.20.0, not 22:** this is what's installed, and the plan's Node 22 isn't needed. `package.json` requires 22.12.0 or newer.
- **The plan file was changed, at the user's request:** the MyCode path in section 16 is fixed, section 16 has a new part, "The separate environment", and the setup steps in section 18 are updated.
- **Landscape test profiles from Day 1:** the player is landscape-only (Day 4 and Day 17).

**Left over:** nothing.

**For you:** nothing needed today. Before Day 18, install Android Studio with a JDK.

**Next:** Day 2, data formats.

## Day 2 - Data formats

**Status:** done (2026-11-27)

**What was built**

- **Schemas:** zod schemas, with TypeScript types taken from them, in `src/formats` for 8 formats: character, rig, body, place, item, episode, story pattern and bag.
- **Shared pieces:** in `src/formats/common.ts`:
  - ids (lowercase words joined by dashes, like `river-1`)
  - English and Hindi text, where the Hindi must be in Devanagari
  - gender for Hindi grammar
  - traits (fly, swim, brave, shy, fast)
  - place tags and move names
  - points and sizes
- **`parseFormat(name, data)`:** checks any data and returns either the value or a readable error that names the format and the field.
- **Sample files:** one for each format in `tests/fixtures/formats`, with three for characters (built-in, drawn and photo).
  - The sample episode has one choice (boat or bridge) whose paths join again.
  - A flag from the boat path changes a later line.
  - Both paths end with the lantern.

**What each format checks, beyond the field types**

- **All formats:**
  - Unknown or misspelled fields are rejected.
  - Each file has `schemaVersion: 1`, so saved data can be migrated later (Day 31).
- **Character:**
  - Each kind (built-in, drawn, photo) has only its own fields.
  - Traits aren't repeated.
- **Rig:**
  - There's a `root` and a `head` joint.
  - Only the root has no parent, and every parent exists.
  - Parents don't loop.
  - Joints and the mouth are inside the image.
- **Body:**
  - The neck point is inside the image.
  - The face isn't bigger than the body.
- **Episode:**
  - The start scene exists, and every "go to" points to a real scene.
  - Every choice has exactly 2 options.
  - Speakers and actors are the episode's characters (speakers can also be the narrator).
  - Only the episode's own item is given.
  - Only listed items are used.
  - The two characters are different.
  - The episode number is 1 to 100.
- **Story pattern:**
  - `approved` must be stated as true or false.
  - There are exactly 3 choice points, each with 2 options.
  - Line version ids are unique.
  - A line that depends on a flag needs a choice that sets that flag.
- **Bag:** an item appears only once.

**Test results**

- **Typecheck:** passed.
- **Lint:** passed.
- **Unit tests:** 66 passed, 0 failed.
  - 64 are new today: 10 sample files are valid, 1 test checks that every format has a sample, and the rest are invalid variants that are each caught.
  - The 2 tests from Day 1 still pass.
- **Screen tests:** 2 passed, 0 failed (phone and tablet).
- **Build:** passed.

**Decisions**

- **New package:** `zod` 4.6.7. It has no dependencies and makes no network requests.
- **New folder:** `src/formats` holds the schemas, because the engine, story and storage code all use them.
- **Photo characters keep a copy of their traits:** the traits are copied from the body when the character is made, so the generator reads the same field for every kind of character.
- **Some checks are left for later days:**
  - **The episode format only checks structure:** walking all 8 routes, counting choice points and checking the item on every route is the checker on Day 29.
  - **The pattern format doesn't check `{slot}` names or grammar markers yet:** those come on Day 21 to Day 23.
- **Choices are part of the scene they end:** a scene ends by going to another scene, asking a choice, or ending the episode, so a choice can't be left hanging.

**Left over:** nothing.

**For you:** nothing needed today. If you want, look over the sample story pattern in `tests/fixtures/formats/pattern.json`. It's test data only, with `"approved": false`, and it shows the shape the real patterns will have from Day 21.

**Next:** Day 3, seeded random numbers.

## Day 3 - Seeded random numbers

**Status:** done (2026-11-27)

**What was built** (all in `src/random.ts`)

- **`generateChildSeed()`:** the child's random number. It's made once per child from the device's secure random source, as 16 hex characters (64 bits). It's the only place in the app that uses true randomness.
- **`makeEpisodeSeed({ characterIds, episodeNumber, childSeed })`:** gives a seed like `gajju|mishti|3|a1b2c3d4e5f60718`.
  - It checks the ids and requires the two characters to be different.
  - It requires the episode number to be 1 to 100.
  - It checks the child seed's format.
  - Character order matters: character 1 is the hero, and swapping the pair gives different episodes.
- **`Random`:** a seeded generator.
  - It turns the seed string into four numbers with the cyrb128 hash, then generates with sfc32. Both are small, well-known and fast.
  - **Helpers:**
    - `next()`: a number from 0 to 1
    - `int(min, max)`: both ends included, and every value equally likely
    - `chance(p)`
    - `pick(list)`
    - `pickMany(list, n)`: n different items
    - `shuffle(list)`: returns a copy and leaves the original alone
  - **`fork(label)`:** a separate generator for one part of the work, such as "pattern" or "lines". It depends only on the seed and the label. So if a later change makes one part draw more numbers, the other parts of every episode stay the same.
- **An ESLint rule:** it blocks `Math.random` and crypto random calls everywhere except `src/random.ts`, so all randomness in the app has to go through this module.

**Test results**

- **Typecheck:** passed.
- **Lint:** passed.
- **Unit tests:** 106 passed, 0 failed. 40 are new today, 36 for `Random` and the seeds and 4 for the ESLint rule.
- **Screen tests:** 2 passed, 0 failed (phone and tablet).
- **Build:** passed.

**What the tests cover**

- **Same seed, same numbers:** the same seed gives the same 1,000 numbers, and different seeds differ.
- **Golden values:** fixed numbers are recorded for a known seed. If the hash or the generator ever changes, this test fails. That matters because such a change would quietly change every child's episodes.
- **Helpers:** ranges, rough fairness, edge cases, and errors for bad input.
- **Seeds:** 4 pairs × 3 children × 100 episodes give 1,200 different seeds and 1,200 different number sequences.
- **The ESLint rule:** it blocks the calls in app code and allows them in `src/random.ts`.

**Decisions**

- **A test I fixed during the run:** my first version of the 1,200-seed test required every seed's first number to be different, and it failed with 1,199 of 1,200.
  - Two different seeds (`gajju|mishti|52|0000…` and `gajju|mishti|32|0123…`) happen to share their first 32-bit number. Their second numbers already differ.
  - With 32-bit numbers, a match like this is expected now and then, so the test was asking for something that isn't guaranteed.
  - The test now compares the first 4 numbers of each seed, and there's a new test that records this exact case.
  - This was a mistake in a test written today, not a bug in the generator, and the test is no weaker for the change.
- **No new packages.**
- **`src/random.ts` sits at the top of `src`**, next to `config.ts`, because the engine, story and UI code all use it.

**Left over:** nothing.

**For you:** nothing needed today.

**Next:** Day 4, the stage.

## Day 4 - The stage

**Status:** done (2026-11-27)

**What was built**

- **`src/engine/layout.ts`:** the stage layout maths.
  - The stage is designed at 1600 × 900 stage units. This "safe area" always fits on screen and stays centred.
  - Wider screens (phones) see more background on the sides, and taller screens (tablets) see more above and below.
  - Backgrounds are drawn at 2400 × 1200, which covers every landscape shape from 4:3 tablets to 21:9 phones.
- **`src/engine/stage.ts`:** the PixiJS stage.
  - It fills its host element and follows window resizes.
  - It draws at the screen's pixel density, up to 2×, to stay fast on cheap phones.
  - It has three layers, from back to front: background, characters and captions.
  - Inside the stage, a world container is scaled and moved by the layout.
- **`src/engine/backgrounds.ts`:** three placeholder backgrounds drawn with simple shapes: forest, river and night sky.
  - The night sky's stars are placed with the seeded `Random`, so they're the same on every run.
  - `GROUND_Y = 760` marks where characters will stand.
- **`src/ui/StageView.tsx`:** a Preact component that creates and destroys the stage. App now shows the stage full screen.
  - The "ToonKatha" heading is still there, hidden visually but readable by screen readers.
  - `?bg=river` or `?bg=night-sky` in the address picks a placeholder background, for trying them out and for tests. Unknown values fall back to the forest.

**Test results**

- **Typecheck:** passed.
- **Lint:** passed.
- **Unit tests:** 129 passed, 0 failed. 23 are new today, covering layout maths on 5 screen sizes, background coverage, the backgrounds and the `?bg=` choice.
- **Screen tests:** 12 passed, 0 failed (phone and tablet). 10 are new:
  - **Screenshots:** of all 3 backgrounds on both sizes. Each test also checks that the canvas covers the whole screen.
  - **Resizing:** the stage follows a change in window size.
  - **No outside requests:** the stage makes no requests outside the app.
- **Build:** passed. The app bundle is about 110 KB gzipped.
- **Screenshot review:** I looked at all 6 reference screenshots. The backgrounds fill the screen on both sizes, with no black bars.

**Problems found and fixed today**

- **Screen tests timed out when run in parallel:** 3 to 8 failed with several browsers at once, and even with 2.
  - Run one at a time, all 12 pass in about 60 seconds.
  - The cause: the test browser draws WebGL in software on the CPU, so parallel browsers starve each other.
  - The fix is `workers: 1` in `playwright.config.ts`. No test was changed or loosened.
- **The river was below the visible area:** on the phone screenshot it sat almost completely below the screen, because I had drawn it below the safe area. It's now inside the safe area, and its screenshots were made again.
- **`-0` instead of `0`:** for a screen with no extra space, the layout's visible area started at `-0`. A unit test caught it, and the code now gives `0`.

**Decisions**

- **New package:** `pixi.js` 8.23.0. It only fetches files the app asks it to load. The new screen test checks that the stage makes no requests outside the app, and Day 89 adds the full privacy test.
- **WebGL is chosen first (`preference: 'webgl'`):** it works on all Android phones. PixiJS also includes a WebGPU renderer, but it isn't used.
- **The Day 1 App unit test now replaces the stage with a stand-in:** jsdom has no WebGL. Its check (the app name heading) is unchanged. The Day 1 screen test is unchanged and still passes.
- **Portrait isn't supported:** a test records that the background doesn't cover a portrait screen. Day 17 adds the full-screen, landscape-only handling.

**Left over:** nothing.

**For you:** if you like, run `npm run dev` and open the three `?bg=` addresses from the README to see the stage. On a phone this only works after Day 18 (the Android app).

**Next:** Day 5, assets and placeholder characters.
