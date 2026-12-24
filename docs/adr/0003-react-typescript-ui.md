# 0003. React + TypeScript for the UI, keeping the current look

- **Status:** Accepted; built (Phase 3); the look it keeps superseded by [0020](0020-one-look-four-palettes.md)
- **Date:** 2026-12-01

## Context

The UI today is plain ES modules in `static/js/` (about 3,000 lines) with no build step. That keeps it small,
but views build HTML by hand and share state through module-level variables (`data.js`, `log.js`), which gets
harder to change safely as the app grows.

The next phases add desktop and mobile shells (0004), a sync layer (0002) and accounts (0001). They need
a UI that is easier to structure, type-check and test, and that runs inside a webview on every platform.

The look is a big part of the app and has to survive the move:
- three styles: Field Notes, Graphite, Daylight
- light and dark modes, with palettes (Cream, Sand; Midnight, Espresso, Plum)
- nine accent colours, cards or compact rows
- WCAG AA contrast for every combination

Options considered:
- **Keep vanilla JS**: no new tools, but no types, and structure stays by hand.
- **Svelte, Vue or Solid**: good options, with smaller ecosystems for the libraries we need (PowerSync, Capacitor).
- **React + TypeScript**: the largest ecosystem, first-class PowerSync and Capacitor support, and types to
  catch mistakes across a growing codebase.

## Decision

We will rebuild the UI in **React with TypeScript**, built with a standard bundler.

- The **look is kept as it is**: the three styles, light/dark modes, palettes, accents and layouts, and the
  token-based `style.css` (styles chosen by attributes on `<html>`). Components use the tokens; they don't
  hard-code colours.
- The calculation modules (`stats.js`, `records.js`, `correlate.js`, `util.js`) have no DOM code. They move
  over as TypeScript **with their tests**, and must give the same answers.
- The UI reads and writes only through the Repository interface (0002).

## Consequences

- Types, components and a clear data flow make changes safer, and work well with Tauri and Capacitor.
- A build step and `node_modules` arrive. "Nothing to install" stays true for the current Python app, but not
  for development of the new UI.
- The move is large. It goes view by view, and each step keeps the app working and the tests green.
- The current tests that check settings agree across `lifestats.py`, `settings.js` and `style.css` need an
  equivalent in the new setup.
- Visual changes during the move are previewed on the demo before they ship.
