# web/src: what every file here needs

The page, a Vite project (ADR 0010) built into `web/dist`. TypeScript is strict, and Prettier formats every file, this
one too. One folder per view, its rules (no DOM) in files next to its components.

## The guide of each folder

Read it before changing something in the folder. The folders without one of their own have a notice that names it.

| Working in                                                                                           | Read               |
| ---------------------------------------------------------------------------------------------------- | ------------------ |
| `backup`, `db`, `demo`                                                                               | `model/CLAUDE.md`  |
| `components`, `icons`                                                                                | `parts/CLAUDE.md`  |
| `missing`                                                                                            | `log/CLAUDE.md`    |
| `records`                                                                                            | `stats/CLAUDE.md`  |
| `templates`                                                                                          | `editor/CLAUDE.md` |
| `App.tsx`, `main.tsx`, `nav.ts`, `motion.ts`, `press.ts`                                             | `shell/CLAUDE.md`  |
| `stats.ts`                                                                                           | `stats/CLAUDE.md`  |
| `locales`, `testing`, `data.ts`, `style.css`, `styles`, `colors.ts`, `i18n.ts`, `text.ts`, `util.ts` | this file          |

## The data

- **The Repository is the only way to the data** (ADR 0002), and nothing calls `fetch`: the linter stops both a fetch and
  a mocked module (`lint.test.ts` says why).
- **Only `main.tsx` does anything when it is imported.** Any other module that touches the page while loading fails
  `imports.test.ts`.
- **`data.ts` is the store**, read by the views through `useStore.ts`. Readings and judgements are kept, so say what
  changed and no more: a save, a skip or `putMetric` drops only that metric; `putCategories` and `putLists` redraw and
  work nothing out again; a new day or a moved start drops everything. What a year goal says (`goalReading`) is kept by its
  object: `putYearGoal` a new one, never change it in place.
- **A reading is found by its day** (`readingsIn`, `readingOn`), never by its place in the list alone.
- **Where the data starts is derived** (`dataStartDay`: the earliest first day or logged day), never a setting.
- **Three questions that sound alike:** `everLogged(id)`, something logged for that metric, ever; `loggedAtAll(day)`, a
  value or a +1 of any metric that day (Clarification 10), the days the correlations keep and Stats and the days to fill
  in count; `sameDayLogs()`, the days on which something was logged that same day (ADR 0021), all that the logging streak
  counts.
- **`groupedDefs()` has the archived metrics too** (Stats, Timeline); `activeGroups()` doesn't (the Log, the cards of
  Stats in use). The days to fill in leave out what `isArchived`.
- **Two forms of a definition:** `DEFS` as the page shows it, with a template's words in the page's language, and
  `rawDefOf` as stored. The editor starts from the second, or it would save a translation as the user's words.
- **"Other":** a metric whose category is null or unknown is in it. `categoryLabel` gives the page's word when it has no
  name, and `own` says whether the user wrote the name.

## Every screen

- **Use the parts** (`parts/CLAUDE.md`): never a button, field, list, menu, sheet or calendar of your own, nor a typed symbol
  as a sign. What can be pressed is 44 px high at least, and colour is never the only sign. A form with a `DateField` asks
  `isDay` before saving.
- **What can be undone is done at once**, with Undo in the one message bar (`shell/notice.ts`). The rest asks through
  `parts/ask.ts`, never `window.confirm`.
- **A new row, card or chart goes inside a `CardBoundary`.**
- **Change section or address through `nav.ts`**, never by importing `App.tsx`. What moves from code moves through
  `motion.ts`, never a View Transition.
- **Whatever sticks or stands at an edge keeps clear of `--bar-top` and `--bar-bottom`.**
- **A form that can hold something typed says so** (`setEditorUnsaved`, or `timeline/unsaved.ts`), and `App.tsx` asks before
  the page closes.

## Colour and size

- **The styles are in `styles/`, a file for each screen or part of one.** `style.css` is only their list, in the order they
  apply: of two rules as strong as each other, the later file wins. A new file goes in that list, or `testing/styles.ts`
  fails. The parts have their own, `parts/parts.css`, which comes after them all.
- **Every colour is a token**, named by its role in `docs/specs/design.md` (`--main`, `--ideal`, `--card`, `--quiet`…).
  The mode and the palette (ADR 0020) are token sets picked by attributes on `<html>`, or on any element.
- **Every font size is `calc(Npx * var(--text-scale))`**, `textPx()` in TypeScript.
- **The 8 colours of metrics and categories** are stored by name (`teal`), one shade per mode (`--color-<name>`;
  `--cat-1..5`, a category's colour by its place, are the first five). They draw icons, edges and chart lines, never
  text. A metric's is its own, else its category's: `colorOf`, `metricVars`.
- `style.test.ts` and `colors.test.ts` read the styles as text; `e2e/colors.spec.ts` reads the contrast of every text,
  goal sign and outline where it is used, in the 8 looks (3:1 for icons against `--page`, `--card` and `--control`).

## Words

- **Every word the page shows goes through `t()`**, `aria-label`, `title` and `placeholder` included, with plurals by
  `count`, in both `locales/en.json` and `locales/es.json`.
- **Names the user wrote are never translated** and carry `data-user-text`. A built-in tag, "Other" and a template's
  group with no name of the user's are translated by their key and don't carry it. A metric's name, description and
  levels that follow their template show in the page's language, and are drawn like any metric's name.
- The words of the "i" (`explain.*`) are the same, word for word, as in `docs/specs/design/session-3/explanations.md`: change
  both.
- The messages of `repository/rules.ts` and `backup/import.ts` are in English only.

## Adding a setting value

`settings/options.ts`, its words in both locales (`settings.<key>.<value>`), and for a palette its block in `styles/tokens.css` and
the short name a phone shows (`settings.palette.<value>Short`). A new setting also needs its scope in `model/settings.ts`.

## Tests

- Next to their module: `*.test.ts`, and `*.test.tsx` for a component, whose first line is `// @vitest-environment jsdom`.
- **Each file loads its own modules** (`isolate: true`, held by `project.test.ts`), and `testing/setup.ts` undoes after each
  test the clock, what was drawn, the language and an open question. A file that draws `<App>` has **one test**, because
  `App.tsx` starts the page once per module load.
- **What `testing/` has, before writing your own:** `seedStore()`, `logged()`, `defOf()`, `fakeToday()`, `localRepository()`;
  a Log row opened and read (`rows.ts`), a choice of a "⋯" (`menus.ts`), a date typed or picked (`dates.ts`), the room of a
  card's drawing (`room.ts`), an answer to the app's own question (`questions.ts`), every goal the model accepts
  (`goals.ts`), a profile at the limits of what the app allows (`extremes.ts`, `goalExtremes.ts`). The tests' metrics are in the model's own
  form, with ids derived from their keys.
- **`fuzz.test.tsx`** draws every view on random definitions the validator accepts (a fixed seed), with values that fit and
  values that don't: nothing may throw, and no `CardBoundary` may show.
