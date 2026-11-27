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

## Day 5 - Assets and placeholder characters

**Status:** done (2026-11-27)

**What was built**

- **The asset manifest:** `assets/manifest.json`, with its format in `src/formats/manifest.ts`. Each character's art entry lists its parts, and each part has these fields:
  - `path`
  - `size`
  - `position`: the top-left corner in the character
  - `pivot`: the joint it turns around
  - `z`: the drawing order
- **What the format checks:**
  - Paths are lowercase and stay inside the assets folder, with no `..` and no web addresses.
  - Ids are unique, and each part appears once.
  - `head` and `body` are required.
  - Parts stay inside the character, and each pivot is inside its part.
- **The assets folder is now Vite's public folder:** everything in it is served as-is and copied into the build. Real art replaces the placeholders by changing files and the manifest only, with no code changes. The steps are in the README.
- **The loader, `src/engine/assets.ts`:**
  - It loads and checks the manifest, and gives a clear error if the manifest is missing or invalid.
  - It loads each part's SVG as a PixiJS texture at 2 pixels per stage unit, so parts stay sharp on high-density screens.
- **Two placeholder built-in characters:** Gajju (a grey elephant) and Mishti (a purple cat).
  - Each is 300 × 420 units with its feet at the bottom middle, split into 7 SVG parts: head, body, both arms, both legs and the tail.
  - The SVGs are hand-written, self-contained shapes.
- **`src/engine/character-view.ts`:** builds a character from its parts. Each part is placed around its own pivot, ready for the moves in Days 9 and 10, and the character is positioned by its feet.
- **On screen:** `Stage.setCharacters` puts characters on the ground line, and the app now shows Gajju and Mishti side by side in the middle of the stage.

**Test results**

- **Typecheck:** passed.
- **Lint:** passed.
- **Unit tests:** 190 passed, 0 failed. 61 are new today:
  - **The real manifest:**
    - It's valid, and every file exists.
    - Both characters have all 7 parts.
    - Each of the 14 SVGs is the size the manifest says.
    - No SVG loads other files or runs scripts.
  - **The manifest format:** invalid variants and bad paths, each caught.
  - **The loader:** with a stand-in for fetching files.
  - **Part placement maths and drawing order.**
  - **Character spacing on the stage.**
- **Screen tests:** 14 passed, 0 failed, on two full runs in a row.
  - **New:** a test checks that the two characters stand on stage and that the manifest and all 14 SVGs load from the app's own server.
  - **Extended:** the requests test now also fails on any page error.
- **Build:** passed. `dist` contains the manifest and the SVGs.
- **Screenshot review:** I made all 6 reference screenshots again, because the stage now shows the characters, and looked at each one. Both characters stand on the ground line on all 3 backgrounds, on phone and tablet.

**Problems found and fixed today**

- **The river screenshot on the phone kept failing:** "screenshot not stable within 5 seconds".
  - I measured before changing anything. Each full phone screenshot takes 3 to 5 seconds, and repeated screenshots were identical byte for byte. So the picture was stable, and the 5-second default left no time for the two matching shots Playwright needs.
  - Screenshots now get 20 seconds, and each screenshot test gets 60 seconds in total. The pixel tolerance (1%) is unchanged.
- **The resize test failed once in a full run:** it passed 8 out of 8 times on its own.
  - The test browser draws the stage at only 5 to 15 frames a second, against 60 for a blank page. It uses SwiftShader, which renders WebGL on the CPU. PixiJS resizes on the next frame, so a resize took about 5.4 seconds, just over the 5-second limit.
  - The resize check now waits up to 15 seconds. It still checks the exact size.

**Decisions**

- **No new packages.**
- **Parts instead of a single image:** the placeholders are split into parts with pivots, as the plan says. Day 6 and Day 7 turn character images into meshes, and the parts and pivots give those days a clear starting point.
- **No code-drawn backgrounds in the manifest yet:** the backgrounds stay code-drawn placeholders. Day 77 (the art pipeline) adds background images to the manifest.
- **Mishti's tail:** the plan's example is a "wobbly purple cat", so I made Mishti purple.

**For later (Day 19, speed)**

- **The frame-rate test needs a fair measure:** this machine's test browser renders WebGL in software at 5 to 15 frames a second, which says nothing about a phone's GPU. Day 19's frame-rate test needs a threshold that makes sense for software rendering, or a check on a real device.
- **The stage redraws every frame even when nothing moves:** drawing only when something changes would save battery on phones.

**Left over:** nothing.

**For you:** if you like, run `npm run dev` and look at the two placeholder characters. When your real BulutvKids character art is ready, the README's "Replacing placeholder art" steps show how to swap it in with no code changes.

**Next:** Day 6, puppet mesh I.

## Day 6 - Puppet mesh I

**Status:** done (2026-11-27)

**What was built**

- **`src/engine/mesh/outline.ts`:** working from the picture to its outline.
  - **The mask:** a yes/no picture made from the image's transparency.
  - **Growing:** the shape grows by a margin.
  - **Tracing:** outlines are traced along pixel edges, both outer edges and holes. Shapes that only touch at a corner stay separate.
  - **Smoothing:** the Douglas-Peucker method, which never moves the outline more than a set tolerance.
  - **Densifying:** every corner is kept, and points are added along long sides, so sharp tips like ears are never cut off.
- **`src/engine/mesh/build.ts`:** turns the mask into triangles.
  - It takes points along the outline plus a grid of points inside, and triangulates them with Delaunay (the `delaunator` package).
  - It keeps a triangle when its middle is inside the shape and the middles of its sides are inside a slightly bigger shape.
  - The settings, in picture pixels at 2 per unit: points 14 units apart, a margin of 2 units, and a smoothing tolerance of 1 unit. The tolerance has to be smaller than the margin, so the mesh edge can never cut into the drawing.
- **`src/engine/mesh/check.ts`:** checks a mesh and reports:
  - drawing pixels that no triangle covers
  - pixels covered twice
  - flat triangles
  - triangles facing the wrong way
- **`src/engine/mesh-view.ts`:** puts the mesh on screen.
  - The character's parts are rendered in their rest pose into one picture with PixiJS, and the transparency is read back.
  - The mesh is built from that, and the character is drawn as a PixiJS `MeshSimple` with the picture as its texture.
  - It also makes a wireframe for the debug view, and compares the mesh drawing with the parts drawing pixel by pixel.
- **The stage now draws characters as meshes.**
- **The debug view, `?debug=mesh`:** shows the triangles over each character and a report panel that says "pass" or "FAIL". This view is where Day 7's pin dragging will go.

**Results on the real characters**

- **Gajju:** 676 triangles from 422 points.
- **Mishti:** 615 triangles from 396 points.
- **Both:** 0 uncovered pixels, 0 bad or overlapping triangles, and a 0.00% difference from the parts, over more than 10,000 compared pixels each.

**Test results**

- **Typecheck:** passed.
- **Lint:** passed.
- **Unit tests:** 249 passed, 0 failed. 59 are new today:
  - **10 sample shapes**, each covered with no pixel missed, with no bad or overlapping triangles, and staying close to the shape. The shapes:
    - rectangle, circle, L-shape and star
    - ring (a shape with a hole)
    - two separate blobs
    - a thin diagonal bar
    - a body with two legs
    - a single pixel
    - two squares that touch only at a corner
  - **Holes and gaps:** a ring's hole stays open, a wide gap between legs stays open, and separate shapes stay separate.
  - **The outline steps:** tracing, smoothing (never more than the tolerance) and densifying (corners kept).
  - **The checker:** it catches a missing triangle, a duplicated one and a flipped one.
  - **The debug view's pass/fail rule.**
- **Screen tests:** 18 passed, 0 failed, on two full runs in a row.
  - **The 6 Day 5 reference screenshots still match, unchanged,** now that characters are drawn as meshes. This is the "looks the same as the image" check.
  - **The debug view:** both characters pass, with no page errors.
  - **A negative control:** with half of Gajju's triangles removed on purpose, the comparison reports a large difference (over 20%), so the 0.00% isn't vacuous.
- **Build:** passed.
- **Screenshot review:** I looked at the debug view. The mesh follows each outline, including Mishti's ear tips and tail, with points spread through the inside.

**Problems found and fixed today**

- **My first coverage checker reported 7 to 28 uncovered pixels**, and some overlaps, on most sample shapes.
  - Every one of them sat exactly on a diagonal side shared by two triangles.
  - The checker divided by the triangle area and worked out the third weight by subtraction, so rounding errors let both triangles claim the pixel, or neither.
  - The fix is to test each side on its own with no division. It was a bug in the checker, not the mesh.
- **The bad-triangle count took the first triangle's direction as correct:** one flipped triangle at the start showed as 59 bad ones. It now goes by the direction most triangles face.
- **Two design problems I caught before running anything:**
  - Spacing outline points evenly could cut off sharp tips. Now every corner is kept.
  - Requiring the middles of triangle sides to be inside the shape could have left holes where the outline curves inward. Side middles are now checked against a slightly bigger shape.

**Decisions**

- **New package:** `delaunator` 5.1.0 (with `robust-predicates` 3.0.3). It's a small, widely used triangulation library from Mapbox that makes no network requests.
- **Delaunay with points inside, instead of only triangulating the outline:** an outline-only triangulation gives long thin slivers that can't bend smoothly. The points inside give Day 7 something to bend.
- **The mesh is built from the rendered picture, not from the separate parts:** drawn characters (Day 45) will arrive as one picture, so all characters go through the same path.
- **The plain parts view stays in the code:** the comparison and the tests still use it.

**Open point for Day 7**

- **Gaps narrower than about 7 units may be bridged:** triangles can join two parts across such a gap. The test with a wide gap (15 units) passes. Gajju's legs are 6 units apart, so a triangle could join them. That's invisible at rest, but it could make one leg pull on the other when they move. Day 7 should check this in the pin-dragging view, and either widen the gap in the placeholder art or keep the legs apart in the weights.

**Left over:** nothing.

**For you:** if you like, run `npm run dev` and open http://localhost:5173/?debug=mesh to see the triangles over both characters and the report panel.

**Next:** Day 7, puppet mesh II.
