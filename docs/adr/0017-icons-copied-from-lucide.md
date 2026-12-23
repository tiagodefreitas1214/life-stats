# 0017. Icons: a set copied from Lucide

- **Status:** Accepted
- **Date:** 2026-12-23

## Context

Step 5.8a gives a metric an optional icon, shown beside its name on the Log card, the creator's preview, the Stats
charts, the Timeline and Settings. The user asked for about 60 simple line icons from one free set, copied into the
repository, with no runtime dependency, and chose Lucide. Emojis are not offered as a metric's icon. Using another
project's drawings is a licence choice, so it needs an ADR.

Options:

- **Lucide's npm package** (`lucide-react` or `lucide`): one more dependency on every build, for a few dozen files, and
  thousands of icons the page never shows.
- **Emojis**: they look different on each system, can't take a metric's colour, and some systems lack the newer ones.
- **Drawing our own**: time spent away from the product, for a worse result.
- **Copying Lucide's SVG files**: the files are data, small and readable, and the page draws them itself.

Lucide's `LICENSE` file, read at release 1.96.0 (23 Dec 2026):

- The icons are under the **ISC** licence: "Copyright (c) 2026 Lucide Icons and Contributors".
- The icons derived from Feather (listed in the same file: among ours, `calendar`, `clock`, `monitor`, `moon`,
  `smartphone`, `target` and `tv`) are also under the **MIT** licence: "Copyright (c) 2013-present Cole Bemis".
- Both ask that the copyright notice and the permission notice "appear in all copies" (ISC) or "be included in all
  copies or substantial portions of the Software" (MIT). Neither asks for anything else.

## Decision

We will copy about 60 of Lucide's SVG files, unchanged, into `web/src/icons/lucide/`, from Lucide's GitHub repository
at a pinned release tag (1.96.0). Nothing is installed.

- **The notices.** Lucide's `LICENSE` is kept verbatim in `web/src/icons/lucide/LICENSE`. The same text, with the
  release tag, is in `web/public/third-party-notices.txt`, which the build copies into `web/dist`. So the notices
  travel with every copy of the page and the app. `icons.test.ts` checks both files, with both copyright lines.
- **How they are drawn.** `icons/icons.ts` reads the files as text when the page is built (`import.meta.glob`, `?raw`).
  `Icon.tsx` draws their shapes inline, in the text's colour (`currentColor`), hidden from screen readers: the metric's
  name always sits beside the icon. The test allows only `path`, `circle`, `line` and `rect` in a file, so a file can
  never bring a script, a style or a link.
- **What is stored.** A metric stores the icon's name (`metrics.icon`, as in ADR 0013). The validator checks only how
  the name is spelled. A name this version doesn't offer (one from a later version) draws no icon and is never refused.
- **Search.** Each icon has a name and search words in both locales (`icons.<name>.label`, `.words`). The search looks
  in English and Spanish whatever the page speaks, and ignores case and accents.
- **Adding one** means downloading its file from the same release, reading it, copying it in unchanged, and adding its
  name and words (`web/src/icons/lucide/README.md`).

This covers a metric's icon. A level's name may hold an emoji, which is the user's own text; a level whose name has no
letter or digit needs a description, which a screen reader reads.

## Consequences

- No new dependency, and the page grows by about 27 KB of SVG text.
- The set is small and can be changed in one place: the folder and the `ICONS` list. A later version can add icons; a
  removed one keeps its stored name, and draws nothing.
- Updating to a newer Lucide release is by hand, file by file. Lucide renamed several icons in its 1.x releases
  (`smile` became `face-slightly-smiling`), so a file is looked up by the name in our list, never by Lucide's.
- The notices must stay in both places. A test fails if either loses a copyright line.
