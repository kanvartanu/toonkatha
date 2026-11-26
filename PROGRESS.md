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
