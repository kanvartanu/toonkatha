# ToonKatha

A phone and tablet app where a child's own characters star in short interactive cartoons, narrated in Hindi and English. Built as a web app (Vite, Preact, TypeScript, PixiJS) wrapped for Android with Capacitor. Everything runs on the phone: no backend, no data leaves the device.

## The plan

The full plan is in `..\instruction_my.txt` (one folder up). Read-only: never change it.

- Sections 4 to 12: what to build and how.
- Section 16: the daily routine to follow every session.
- Section 17: the day-by-day plan.
- Section 18: the commands.

## Every session

When asked to "do the next day" (or anything similar):

1. Read `PROGRESS.md` (if it exists) and section 16 of `..\instruction_my.txt`.
2. Find the first day in section 17 not marked done in `PROGRESS.md`. If `PROGRESS.md` doesn't exist, it's Day 1.
3. Follow the routine in section 16: build, test, update `PROGRESS.md`, commit locally as "Day N: <title>", then give a short plain summary with test numbers, the commands to see the result, and anything the user needs to do.

## Hard rules

- Work only inside this MyCode folder. The only outside file allowed is `..\instruction_my.txt`, read-only.
- Nothing may leave the phone: no analytics, ads, crash, AI or other SDKs that send data, and no backend.
- Ask before adding any package that makes network requests.
- Never skip, weaken or delete a test to make it pass.
- Commit locally only. Never push or add a remote.
- Story patterns are drafted with `"approved": false`. Only the user sets them to true.
