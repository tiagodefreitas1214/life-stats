// The documents lead to each other, and the code's comments lead to them (plan step E.3): no link and no name of a
// section may lead to what isn't there any more. The files are looked for in named folders of the repository, never in
// all of it: data/ is the user's.
import { expect, test } from 'vitest';

const DOCS = byPath(
  import.meta.glob<string>(
    [
      '../../*.md',
      '!../../docs/adr/0000-template.md', // its links are examples
      '../../{docs,desktop,tools,.github,.claude}/**/*.md',
      '../e2e/**/*.md',
      './**/*.md',
      '!**/node_modules/**',
    ],
    { query: '?raw', import: 'default', eager: true, exhaustive: true },
  ),
);
/** Every file a document may link to. Only the names are read. */
const FILES = new Set(
  Object.keys({
    ...DOCS,
    ...byPath(
      import.meta.glob(
        [
          '../../LICENSE',
          '../../{docs,tools,.github}/**',
          '../../desktop/src-tauri/*.*',
          './**',
          '../*.*',
          '../{e2e,test,public}/**',
        ],
        { query: '?url', exhaustive: true },
      ),
    ),
    'web/src/docs.test.ts': '',
  }),
);
const FOLDERS = new Set(
  [...FILES].flatMap((file) => file.split('/').map((_, i, parts) => parts.slice(0, i).join('/'))),
);
const CODE = byPath(
  import.meta.glob<string>(['./**/*.{ts,tsx,css}', '../e2e/**/*.ts', '!./docs.test.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
);
const WORKFLOWS = byPath(
  import.meta.glob<string>('../../.github/workflows/*.yml', {
    query: '?raw',
    import: 'default',
    eager: true,
    exhaustive: true,
  }),
);

/** What a glob gives, by path from the repository's folder and with the same line endings everywhere. */
function byPath<T>(found: Record<string, T>): Record<string, T> {
  const path = (key: string) =>
    key.startsWith('../../') ? key.slice(6) : key.startsWith('../') ? `web/${key.slice(3)}` : `web/src/${key.slice(2)}`;
  const same = (value: T) => (typeof value === 'string' ? (value.replace(/\r\n/g, '\n') as T) : value);
  return Object.fromEntries(Object.entries(found).map(([key, value]) => [path(key), same(value)]));
}

/** Where a link of the document `from` leads, from the repository's folder; '..' first when that is out of it. */
function leadsTo(from: string, link: string): string {
  const path = from.split('/').slice(0, -1);
  for (const part of decodeURI(link).split('/')) {
    if (part === '..' && path.length && path.at(-1) !== '..') path.pop();
    else if (part && part !== '.') path.push(part);
  }
  return path.join('/');
}

/** The links of a text to other files: not to the web, nor inside the same page, nor what only shows how to write one. */
const linksOf = (text: string) =>
  [
    ...text
      .replace(/^```[\s\S]*?^```/gm, '')
      .replace(/`[^`\n]*`(?!\])/g, '')
      .matchAll(/\]\(([^)\s]+)\)/g),
  ]
    .map((match) => match[1]!.replace(/#.*$/, ''))
    .filter((link) => link && !/^[a-z]+:/.test(link));

/** The links of `docs` that lead nowhere. */
const broken = (docs: Record<string, string>) =>
  Object.entries(docs).flatMap(([from, text]) =>
    linksOf(text)
      .filter((link) => {
        const to = leadsTo(from, link);
        return !FILES.has(to) && !FOLDERS.has(to);
      })
      .map((link) => `${from}: ${link}`),
  );

test('every link from one document to another leads to a file that exists', () => {
  expect(Object.keys(DOCS).length).toBeGreaterThan(40);
  expect(Object.values(DOCS).flatMap(linksOf).length).toBeGreaterThan(150);
  expect(broken(DOCS)).toEqual([]);
});

test('a link that leads nowhere is found, from any folder', () => {
  const text =
    'See [the design](design.md#icons), [one](../nothing.md), [web](https://example.org/a.md) and [here](#top).';
  expect(broken({ 'docs/specs/metric-creator.md': text })).toEqual(['docs/specs/metric-creator.md: ../nothing.md']);
  expect(broken({ 'README.md': text })).toEqual(['README.md: design.md', 'README.md: ../nothing.md']);
  expect(broken({ 'README.md': 'Like `[name](path.md)`, but [`this`](gone.md).' })).toEqual(['README.md: gone.md']);
});

test('every document that a text or a comment names by its path is there', () => {
  // The archive says how things were, with the paths of then; and `git show <commit>:docs/…` is of then too.
  const now = Object.entries({ ...DOCS, ...CODE, ...WORKFLOWS }).filter(([from]) => !from.startsWith('docs/archive/'));
  const named = now.flatMap(([from, text]) =>
    [...text.matchAll(/(?<![\w./:-])docs\/[\w./-]+\.\w+/g)].map((match) => ({ from, path: match[0] })),
  );
  expect(named.length).toBeGreaterThan(100);
  expect(named.filter(({ path }) => !FILES.has(path)).map(({ from, path }) => `${from}: ${path}`)).toEqual([]);
});

/** The sections of the design that a comment names, as `design/log.md, "An open row"`, whole also when it wraps. */
const sectionsIn = (code: string) => {
  const flat = code.replace(/\s*\n\s*(?:\/\/|\*(?!\/))?\s*/g, ' ');
  return [...flat.matchAll(/\b(design(?:\/[\w-]+)?\.md)(?:, "((?:[^"]|"i")+?)")?/g)].map((match) => ({
    file: `docs/specs/${match[1]!}`,
    section: match[2] ?? '',
  }));
};

/** The titles of a document: its headings, and what its paragraphs begin with in bold. Quotes and case don't count. */
const plain = (text: string) => text.replace(/[“”"]/g, '').replace(/[’]/g, "'").toLowerCase();
const titlesOf = (text: string) =>
  [...text.matchAll(/^#+ (.+)$|\*\*(.+?)\*\*/gm)].map((match) => plain((match[1] ?? match[2])!));

test('every section of the design that a comment names is in that file', () => {
  const named = Object.entries(CODE).flatMap(([from, code]) => sectionsIn(code).map((it) => ({ from, ...it })));
  expect(named.length).toBeGreaterThan(80);
  const lost = named.filter(({ file, section }) => {
    const text = DOCS[file];
    return !text || !titlesOf(text).some((title) => title.includes(plain(section)));
  });
  expect(lost.map(({ from, file, section }) => `${from}: ${file}, "${section}"`)).toEqual([]);
});
