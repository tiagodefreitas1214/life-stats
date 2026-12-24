# Icons from Lucide

These SVG files are copied unchanged from [Lucide](https://lucide.dev), release
[1.96.0](https://github.com/lucide-icons/lucide/tree/1.96.0/icons), downloaded on 23 Dec 2026 (ADR 0017). Nothing
from Lucide is installed: the page draws these files itself (`../Icon.tsx`).

`LICENSE` is Lucide's licence file, verbatim. It asks that its notices appear in all copies, so the same text ships in
`web/public/third-party-notices.txt`, which the build copies into `web/dist`. `icons.test.ts` checks both.

To add an icon: download its `.svg` from the same release, read it (only `path`, `circle`, `line` and `rect`, as the
test requires), put it here unchanged, and add its name to `ICONS` in `../icons.ts` with its words in both locales
(`icons.<name>.label` and `.words`), and its line in `checksums.txt`: the file's id in Lucide's repository at the
release (`git hash-object --no-filters <file>` gives the same one), which the test compares.

The interface's own icons are in `../interface/`.
