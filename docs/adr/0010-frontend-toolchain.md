# 0010. Frontend toolchain and dependencies for the React page

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

ADR 0003 decided that the page moves to React + TypeScript "built with a standard bundler". Phase 3 does that
move, and every tool it brings is a new dependency. Until now the page had none: plain ES modules in
`static/`, served as they are. This record says which packages arrive, why each one, where the page lives
and how it is built, so the move can go step by step while the app keeps working.

Forces:
- The Python server serves the page until Phase 4, and `lifestats-server.exe` carries it (0008). Whatever
  builds the page must give it a folder of plain files.
- The page runs in WebView2 (the Windows app, 0004) and current browsers, later in Capacitor. No old browsers.
- The move goes view by view (plan step 3.6). Plain `.js` modules and new `.ts`/`.tsx` files live side by side
  for a while, and both must build and lint.
- Few dependencies, each pinned, as for the desktop app (0009). Running the server from source still needs no
  install beyond Python; building the page needs Node.js, which the dev setup already has (22+).

Options considered for the build: **Vite** (the standard for React, fast, plain static output, built-in dev
server with a proxy for `/api/`), webpack (more configuration, slower), esbuild alone (no dev server or HTML
handling of its own), Parcel (smaller community). For tests: **Vitest** (same config and transforms as Vite)
or Jest (a second transform pipeline). For end-to-end tests: **Playwright** (first-class Chromium, which
WebView2 is built on; screenshots; runs in CI) or Cypress (heavier, slower in CI).

## Decision

We will keep the page in a new folder **`web/`**, a Vite project:
- Sources in `web/src/`, files copied as they are (fonts, textures, icons) in `web/public/`, and
  `web/index.html`. `static/` moves there with its history (plan step 3.1).
- `npm run build` writes **`web/dist/`**. The server serves that folder when run from source, and the exe
  carries it as `static/`. `/dist/` at the repository root stays PyInstaller's output.
  `tools/build_server.py` builds the page before the exe, every time, so an exe never carries an old page.
- `npm run dev` serves the page with live reload and sends `/api/` to a running server (the demo on port
  8766 by default), putting the saved settings on `<html>` as the server does.
- Run from source without a build, the server answers the page with a short "build it first" page instead.

Packages, each pinned to one exact version in `web/package.json`, with `web/package-lock.json` committed
(a test checks both, and that every package has its line here):

| Package | Version | Kind | Why | From step |
|---|---|---|---|---|
| `vite` | 8.4.1 | dev | Bundler and dev server | 3.1 |
| `typescript` | 6.0.3 | dev | Type-checking (`tsc --noEmit`); Vite compiles. 6.0, not 7: `typescript-eslint` supports up to 6.0 | 3.1 |
| `vitest` | 5.1.2 | dev | Unit tests, with Vite's own config | 3.1 |
| `eslint` | 10.16.0 | dev | Lint | 3.1 |
| `@eslint/js` | 10.0.1 | dev | ESLint's recommended rules | 3.1 |
| `typescript-eslint` | 8.74.0 | dev | Lint rules and parser for TypeScript | 3.1 |
| `globals` | 17.15.0 | dev | Browser and Node global names for ESLint | 3.1 |
| `prettier` | 3.10.2 | dev | Formatting of new TypeScript files (the old `.js` files keep their layout until they are ported) | 3.1 |
| `@playwright/test` | 1.65.2 | dev | End-to-end tests and screenshots on the demo, in Chromium | 3.3 |
| `react` | 19.3.1 | runtime | The UI (0003) | 3.5 |
| `react-dom` | 19.3.1 | runtime | Renders React in the page | 3.5 |
| `@vitejs/plugin-react` | 6.3.1 | dev | JSX and fast refresh in Vite | 3.5 |
| `@types/react` | 19.3.3 | dev | Types for React | 3.5 |
| `@types/react-dom` | 19.3.0 | dev | Types for React DOM | 3.5 |
| `eslint-plugin-react-hooks` | 7.1.1 | dev | Lint rules for hooks, which catch real bugs (missing dependencies, hooks in conditions) | 3.5 |
| `jsdom` | 31.0.1 | dev | A DOM for component tests in Vitest | 3.5 |
| `@testing-library/react` | 16.3.3 | dev | Component tests that use the page as a person would | 3.5 |
| `i18next` | 27.2.11 | runtime | Translations, plurals and interpolation (plan step 3.7) | 3.7 |
| `react-i18next` | 18.0.3 | runtime | i18next for React components | 3.7 |

A package arrives in the step that needs it, with this version. A different version, or a package not in this
table, needs a new ADR.

And we will **not** add:
- A router: the tab, range and metrics live in the address hash as today, with a small hook of our own.
- A state library (Redux, Zustand…): React's own state and context are enough for one person's log; data goes
  through the Repository interface (0002).
- A CSS framework or CSS-in-JS: `style.css` and its tokens stay as they are (0003).
- A chart library: the charts are our own SVG today and stay so.

## Consequences

- Types, lint, unit tests, end-to-end tests and a dev server with live reload, from one config.
- Building the page needs Node.js and `npm ci` in `web/`. `build_server.py`, the CI jobs that build the exe and
  the release workflow run the build; the Python tests don't need it.
- Python's tests no longer read the page's files from where the server serves them: the settings test reads
  `web/src/`, and the static-file tests use a small stand-in page.
- Updates are by hand: change the pin and the lockfile, run `npm run check`, and record a new version in a new
  ADR. Packages from npm run at build time on this PC and in CI; React and i18next also run in the page.
- `node_modules/` is about 100 packages for the tools of step 3.1, more with React and Playwright; it is never
  committed and never ships. Only `web/dist/` ships.
