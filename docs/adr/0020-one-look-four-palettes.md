# 0020. One look with four palettes, and weeks from Monday

- **Status:** Accepted
- **Date:** 2026-12-24
- **Supersedes** the part of [0003](0003-react-typescript-ui.md) that keeps the current look: the three styles, their
  palettes, the nine accents, and cards or rows. React and TypeScript stand.
- **Changes** the settings listed in [0013](0013-data-model-version-1.md), point 5. Their scopes and tables stand.
- The design itself is [`docs/specs/design.md`](../specs/design.md); this ADR only records why.

## Context

The look can be combined in many ways: 3 styles, 7 palettes, 9 accents, cards or rows, and 6 fonts. The tests check the
contrast of 21 combinations of style, mode and palette, and every new screen has to look right in all of them. The
Redesign gives every screen a new drawing: with rings, turning cards and a new main chart, it would have to be drawn and
checked for each style.

The app is not used by anyone else yet, so this is the cheapest moment to choose. Each combination costs work on every
screen, and together they make Settings long.

"Week starts on" (Monday or Sunday) has a similar cost: it is a parameter of every calculation that reads weeks (goals,
streaks, records, charts, weekdays). Changing it also judged the whole past again, so a streak could change without
anything new being logged.

Options:

- **Keep the three styles and redraw each.** Three designs for one app, and every later phase pays for it again.
- **One look with no choice at all.** Simplest, but the user wants a choice of colour.
- **One look with four palettes, each in light and dark.** Chosen: 8 combinations, and a palette changes only two colours
  and the one or two goal colours that depend on them.

## Decision

- **One look.** The styles Field Notes, Graphite and Daylight, their textures, the light and dark palettes, the accents,
  the cards or rows choice and the font choice are deleted, with their CSS, words, files and tests.
- **Four palettes:** `blue-violet` (the default), `coral-indigo`, `green-amber` and `ink-mint`. One setting, `palette`,
  with the scope 'device', like `mode`: a dark laptop and a light phone can each look right.
- **Inter is the only family,** with `tabular-nums` everywhere. The text size stays (90, 100 and 115%).
- **WCAG AA holds in the 8 looks,** and tests check it: 4.5:1 for text where it is used, 3:1 for icons, category colours,
  goal states and outlines.
- **The week always runs Monday to Sunday.** The `weekStart` setting and every parameter that carried it are deleted.
  Goals on set weekdays are stored by weekday (Monday 1 to Sunday 64), so they don't change. Whoever had Monday, the
  default, sees no result change.
- **Old keys are ignored, never an error.** A database or an export that still holds `style`, `lightPalette`,
  `darkPalette`, `accent`, `metricView`, `font` or `weekStart` opens as usual. Nothing reads them, and nothing deletes them.

## Consequences

- 8 looks to test instead of 21, and one drawing per screen. Settings goes from ten choices of look and reading to four:
  palette, light or dark, text size and language.
- The app ships one font file instead of seven, and `style.css` loses its largest blocks.
- Whoever liked a style loses it. There is no way back but a new ADR.
- Whoever chose Sunday sees their weeks, streaks by week and records by week worked out again from Monday. No logged
  value changes. Until the first usable version no real user is on this code, so nobody is affected today.
- Between R.2 and the later steps, the screens not yet redrawn show their old layout in the new colours.
