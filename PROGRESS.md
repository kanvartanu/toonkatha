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
