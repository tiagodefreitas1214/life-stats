# The interface's icons, from Lucide

These SVG files are copied unchanged from [Lucide](https://lucide.dev), release
[1.96.0](https://github.com/lucide-icons/lucide/tree/1.96.0/icons), downloaded on 24 Dec 2026 (ADR 0017). Nothing from
Lucide is installed: the page draws them itself (`../UiIcon.tsx`). Lucide's licence is `../lucide/LICENSE`, and ships in
`web/public/third-party-notices.txt`; it covers these files too.

They are kept apart from the icons a person picks for a metric (`../lucide/`), and none is ever one of those: each has
one meaning in the whole app, in the tables under "Icons" in `docs/specs/design.md`. Six of that list are Lucide's
older names; the files here have the release's:

| In `design.md`    | File                                 |
| ----------------- | ------------------------------------ |
| `archive-restore` | `archive-arrow-up`                   |
| `circle-alert`    | `circle-exclamation-point`           |
| `history`         | `rotate-ccw-clock`                   |
| `trash-2`         | `trash`                              |
| `triangle-alert`  | `triangle-exclamation-point`         |
| `unfold-vertical` | `arrows-from-axis-dashed-horizontal` |

To add one: download its `.svg` from the same release, read it (only `path`, `circle`, `line` and `rect`), put it here
unchanged, add its name to `UI_ICONS` in `../interface.ts`, and its line to `checksums.txt`: the file's id in Lucide's
repository at the release (`git hash-object --no-filters <file>` gives the same one). `../interface.test.ts` checks all
of it.
