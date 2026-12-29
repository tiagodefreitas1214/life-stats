# Faster work (before Year goals)

**Goal:** every later chat reads less and waits less, with the same quality or better. No feature changes, and nothing a
user can see. A step that would lower the quality isn't done, and this file says why.

## Rules of this phase

1. The hard rules of `CLAUDE.md` stay word for word.
2. **Nothing is lost.** Every rule, warning and reason that leaves a file gets a new place. Only two things may go: a
   repetition of what stands elsewhere, and a description of something that no longer exists.
3. **The built app stays identical:** at the end of every step, the files of `web/dist/assets/` have the hashes below, on
   the same computer. If one differs, the step stops until it is known why.
4. No test is deleted, skipped or made weaker, and their count never goes down.
5. No refactoring of the TypeScript code, no new dependency, no version change.

## The steps

One issue, one branch and one PR each, in this order (milestone "Faster work (before Year goals)"). The checks come
second, so the steps after them wait less for GitHub.

- [x] **E.1** Measure (#354)
- [x] **E.4** The checks, on GitHub and on the PC (#355)
- [ ] **E.2** The map and the guides (#356)
- [ ] **E.3** The documents (#357)
- [ ] **E.5** The styles by screen (#358)
- [ ] **E.6** Measure again (#359)

## Before and after

### What a chat reads

In bytes, as git stores the files.

| When | Before (a1b0660) | After |
| --- | --- | --- |
| At the start: `CLAUDE.md` | 52,721 | |
| Before changing a screen: that, `design.md` (146,879) and `redesign.md` (155,455) | 355,055 | |

### What a PR waits for, on GitHub

The median of the last 20 runs that finished, passed or failed (27 and 28 December 2026), and the shortest and longest.

| Job | Before | After |
| --- | --- | --- |
| `e2e` | 23 min 9 s (20:42 to 26:14) | |
| `desktop (windows)` | 3 min 15 s (2:32 to 3:53) | |
| `node` | 2 min 52 s (2:10 to 3:41) | |
| `personal-data` | 6 s (4 to 8) | |
| The whole run | 23 min 21 s (20:50 to 26:27) | |

Only `e2e` makes a PR wait. Of its time, about 40 s get the machine ready and the rest is the 276 tests, one after
another.

### On this PC

Windows 11, Intel i5-12450H (8 cores, 12 threads), plugged in. The fixed loop of `docs/dev-setup.md` read 110 ms before
these runs and 175 to 195 ms right after a heavy one, so the processor slows down as it warms up: a difference under a
quarter says nothing.

| Check | Before | After |
| --- | --- | --- |
| Types (`tsc`) | 9 s | |
| Lint (ESLint) | 18 s | |
| Formatting (Prettier) | 15 s | |
| Unit tests (Vitest), 2,617 in 179 files | 3 min 23 s, one test out of time (below) | |
| End-to-end tests (Playwright), 276 | 36 min 17 s, all passed | |
| Build (Vite) | 4 s | |

**One test ran out of time here:** "every goal the creator can make" in `web/src/metrics/total.test.ts` has 60 s, and
takes longer while every core of this PC is busy with another file. It passes alone and on GitHub. It was so before this
phase.

## The built app, for rule 3

The SHA-256 of what `npm run build` made from `main` at a1b0660 on this PC. Only builds in the same folder can
be compared: the icons go into the script as text, with the line endings they have on the disk. Windows writes CRLF and
GitHub LF, and in this folder one icon, `arrow-left-right.svg`, has LF (a new copy of the repository on this PC gives
another script, which differs in that icon alone).

```
2dc790444a1a687e86cdaab0b7ebf8df3acfe0bdf4a42b8eb3a315015f99cd52  index-H-wNQli2.js
25788d3e06a2a29068dc122215654da9fa5aba884dcfe9a44fc00efda786cbad  index-yqP1GFCi.css
179b9ead9276152427a51ff88a9e670fb35a13ff432713f9fdf0a4788ecdb3b5  sqlite3-1OfyVWLO.wasm
eb5538f9486db2560d141988cb7fc41dbe28e543059cb5930527763f1752bfa9  sqlite3-opfs-async-proxy-DZfWh9lZ.js
5032c4cf16c7d6bed14d28867ef92037b5a5ca495028453cf858e90512beea90  worker-BRnQjfxu.js
```
