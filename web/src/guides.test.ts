// The map and the guides Claude Code reads (plan step E.2): the root CLAUDE.md, one in each folder that needs it, and a
// notice in each folder whose rules are in another's. They stay short, name only files that exist, and leave no folder
// out. The files are looked for in named folders of the repository, never in all of it: data/ is the user's.
import { expect, test } from 'vitest';
import settingsText from '../../.claude/settings.json?raw';

const TEXTS = byPath(
  import.meta.glob<string>(
    [
      '../../CLAUDE.md',
      '../../desktop/CLAUDE.md',
      '../../.claude/skills/*/SKILL.md',
      '../e2e/CLAUDE.md',
      './**/CLAUDE.md',
    ],
    { query: '?raw', import: 'default', eager: true, exhaustive: true },
  ),
);
/** Every file a guide may name. Only the names are read. */
const FILES = new Set([
  'web/src/guides.test.ts',
  ...Object.keys(
    byPath(
      import.meta.glob(
        [
          './**',
          '../*.*',
          '../{e2e,test,public}/**',
          '../../*.md',
          '../../desktop/*.*',
          '../../desktop/src-tauri/*.*',
          '../../desktop/src-tauri/{src,capabilities,icons,permissions}/**',
          '../../{docs,tools,.github,.githooks,.claude}/**',
        ],
        { query: '?url', exhaustive: true },
      ),
    ),
  ),
]);
const FOLDERS = new Set([...FILES].flatMap((file) => parents(file)));
/** Made when something runs, so not there on a new clone; and the user's own, which no test may look for. */
const NOT_THERE = [/^web\/dist\b/, /^web\/test-results\b/, /^data\/$/, /^tracker\.db$/, /^\.env$/];

const ROOT = 'CLAUDE.md';
const PAGE = 'web/src/CLAUDE.md';
const guides = Object.keys(TEXTS).filter((path) => path.endsWith('CLAUDE.md'));
/** A notice only says which guide has the rules of its folder. */
const NOTICE =
  /^Before changing something here, read `(web\/src\/\w+\/CLAUDE\.md)`: it has the rules of `(\w+)\/` too\.\s*$/;
const notices = guides.filter((path) => NOTICE.test(TEXTS[path]!));
const fullGuides = guides.filter((path) => path !== ROOT && !notices.includes(path));

/** What a glob gives, by path from the repository's folder and with the same line endings everywhere. */
function byPath<T>(found: Record<string, T>): Record<string, T> {
  const path = (key: string) =>
    key.startsWith('../../') ? key.slice(6) : key.startsWith('../') ? `web/${key.slice(3)}` : `web/src/${key.slice(2)}`;
  const same = (value: T) => (typeof value === 'string' ? (value.replace(/\r\n/g, '\n') as T) : value);
  return Object.fromEntries(Object.entries(found).map(([key, value]) => [path(key), same(value)]));
}

/** The folders a file is in, from the nearest one up. */
function parents(file: string): string[] {
  const parts = file.split('/').slice(0, -1);
  return parts.map((_, i) => parts.slice(0, parts.length - i).join('/'));
}

/** A guide's text without its blocks of commands. */
const prose = (text: string) => text.replace(/^```[\s\S]*?^```/gm, '');

/** The files and folders a text names: what stands in backticks and ends as a file does, or has a slash. */
function named(text: string): string[] {
  const quoted = [...prose(text).matchAll(/`([^`\n]+)`/g)].map((match) => match[1]!);
  const file = /\.(tsx?|mjs|css|json|md|sql|rs|toml|yml|html|ps1|txt|db)$/;
  const branch = /^(feat|fix|refactor|chore|docs|test)\/\d/;
  return quoted.filter((it) => /^[\w.][\w./-]*$/.test(it) && (file.test(it) || it.includes('/')) && !branch.test(it));
}

/** Where a guide's short names are looked for: its own folder, those whose notice names it, and the folders above. */
function placesOf(guide: string): string[] {
  const own = parents(guide)[0] ?? '';
  const covered = notices.filter((path) => TEXTS[path]!.includes(`\`${guide}\``)).map((path) => parents(path)[0]!);
  const rust = own === 'desktop' ? ['desktop/src-tauri', 'desktop/src-tauri/src'] : [];
  const root = guide === ROOT ? ['docs/adr', 'tools'] : [];
  return [own, ...covered, ...rust, ...root, 'web/src', 'web/src/testing', 'web', ''];
}

/** The names of a text that lead nowhere. */
function missing(text: string, places: string[]): string[] {
  return named(text).filter((name) => {
    if (NOT_THERE.some((it) => it.test(name))) return false;
    const bare = name.replace(/\/$/, '');
    return !places.some((place) => {
      const path = place ? `${place}/${bare}` : bare;
      return FILES.has(path) || FOLDERS.has(path);
    });
  });
}

/** What stands in backticks in the first column of a text's tables. */
const firstColumn = (text: string) =>
  [...text.matchAll(/^\| ([^|]+) \|/gm)].flatMap((row) =>
    [...row[1]!.matchAll(/`([^`]+)`/g)].map((match) => match[1]!),
  );

test('the root file and the guides stay short', () => {
  expect(TEXTS[ROOT]!.split('\n').length, 'lines of CLAUDE.md').toBeLessThanOrEqual(200);
  expect(TEXTS[ROOT]!.length, 'characters of CLAUDE.md').toBeLessThanOrEqual(12_000);
  const long = fullGuides.filter((path) => TEXTS[path]!.length > 8_000);
  expect(long, 'guides over 8,000 characters').toEqual([]);
});

test('every file and folder a guide names exists', () => {
  const lost = Object.entries(TEXTS).flatMap(([path, text]) =>
    missing(text, placesOf(path)).map((name) => `${path}: ${name}`),
  );
  expect(lost).toEqual([]);
});

test('a name that leads nowhere is found', () => {
  const text =
    'See `data.ts`, `log/line.ts`, `log/`, `nothing.ts`, `log/nothing.ts` and `nowhere/`, not `t()` or `a.b`.';
  expect(missing(text, placesOf(PAGE))).toEqual(['nothing.ts', 'log/nothing.ts', 'nowhere/']);
  // A short name counts only in the folders its guide has the rules of.
  expect(missing('`driver.ts`', placesOf('web/src/model/CLAUDE.md'))).toEqual([]);
  expect(missing('`driver.ts`', placesOf('web/src/log/CLAUDE.md'))).toEqual(['driver.ts']);
});

test('every guide is in the map', () => {
  expect(fullGuides.length).toBeGreaterThan(10);
  expect(fullGuides.filter((path) => !TEXTS[ROOT]!.includes(`\`${path}\``))).toEqual([]);
});

test('every folder in the two maps exists', () => {
  const map = /## The map\n([\s\S]*?)\n## /.exec(TEXTS[ROOT]!)![1]!;
  const page = /## The guide of each folder\n([\s\S]*?)\n## /.exec(TEXTS[PAGE]!)![1]!;
  const names = [...firstColumn(map), ...firstColumn(page)];
  expect(names.length).toBeGreaterThan(30);
  const there = (name: string) =>
    ['', 'web/src/'].some((place) => FILES.has(place + name) || FOLDERS.has(place + name));
  expect(names.filter((name) => !there(name))).toEqual([]);
});

test('every folder of web/src has a guide, a notice, or its line in the guide of web/src', () => {
  const folders = [...FOLDERS].filter((folder) => /^web\/src\/\w+$/.test(folder));
  expect(folders.length).toBeGreaterThan(20);
  const listed = firstColumn(TEXTS[PAGE]!);
  const alone = folders.filter(
    (folder) => !guides.includes(`${folder}/CLAUDE.md`) && !listed.includes(folder.replace('web/src/', '')),
  );
  expect(alone).toEqual([]);
});

test('a notice names a guide that is there, and that says it has the rules of that folder', () => {
  for (const path of notices) {
    const [, guide, folder] = NOTICE.exec(TEXTS[path]!)!;
    expect(path).toBe(`web/src/${folder}/CLAUDE.md`);
    expect(fullGuides, path).toContain(guide);
    expect(TEXTS[guide!], `${guide} has the rules of ${folder}/`).toContain(`${folder}/`);
  }
});

test('no guide loads another file at the start of a chat', () => {
  // `@path` in a CLAUDE.md is an import: Claude Code would read it at once, whatever the chat is about.
  const imports = guides.filter((path) => /(^|\s)@[\w.~/]/m.test(prose(TEXTS[path]!).replace(/`[^`]*`/g, '')));
  expect(imports).toEqual([]);
});

test("Claude Code is denied the user's data, and never the development folder", () => {
  const { permissions } = JSON.parse(settingsText) as { permissions: { deny: string[]; allow?: string[] } };
  for (const folder of [
    '/data/**',
    '~/AppData/Roaming/LifeStats/**',
    '~/AppData/Roaming/LifeStats-before-import-*/**',
  ]) {
    expect(permissions.deny).toContain(`Read(${folder})`);
    expect(permissions.deny).toContain(`Edit(${folder})`);
  }
  expect(permissions.deny.filter((rule) => rule.includes('LifeStats-dev'))).toEqual([]);
});
