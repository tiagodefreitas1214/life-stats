// The interface's icons (ADR 0017): every file as Lucide's release has it, each drawing one thing only, and no typed
// symbol left in the page where an icon says it.
import { describe, expect, test } from 'vitest';
import interfaceSums from './interface/checksums.txt?raw';
import metricSums from './lucide/checksums.txt?raw';
import { ICONS, iconFile } from './icons';
import { UI_ICONS, uiIconFile, uiIconFiles, uiIconShapes } from './interface';

const lf = (s: string) => s.replace(/\r\n/g, '\n');

/** A file's id as git names it, which is how Lucide's own repository lists it at the release. */
async function gitId(text: string): Promise<string> {
  const body = new TextEncoder().encode(lf(text));
  const head = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array([...head, ...body]);
  const hash = await crypto.subtle.digest('SHA-1', all);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const listed = (sums: string) =>
  Object.fromEntries(
    lf(sums)
      .trim()
      .split('\n')
      .map((line) => line.split(' ').reverse()),
  ) as Record<string, string>;

test.each([
  ['the interface’s', UI_ICONS, uiIconFile, interfaceSums],
  ['the metrics’', ICONS, iconFile, metricSums],
] as const)('%s icons are Lucide’s files, unchanged', async (_, names, fileOf, sums) => {
  const ids: Record<string, string> = {};
  for (const name of names) ids[name + '.svg'] = await gitId(fileOf(name)!);
  expect(ids).toEqual(listed(sums));
});

test('every interface icon has its file, every file is one, and none is also a metric icon', () => {
  expect(uiIconFiles().sort()).toEqual([...UI_ICONS].sort());
  expect(new Set(UI_ICONS).size).toBe(UI_ICONS.length);
  expect(UI_ICONS.filter((name) => (ICONS as readonly string[]).includes(name))).toEqual([]);
});

test('each file is a line drawing in the text’s colour, with nothing but shapes', () => {
  for (const name of UI_ICONS) {
    const svg = lf(uiIconFile(name)!);
    const inner = svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
    const tags = inner.match(/<[a-zA-Z]+/g)!;
    expect(svg, name).toContain('viewBox="0 0 24 24"');
    expect(svg, name).toContain('stroke="currentColor"');
    expect(
      tags.every((tag) => /^<(path|circle|line|rect)$/.test(tag)),
      name,
    ).toBe(true);
    expect(inner, name).not.toMatch(/href|on[a-z]+=|style|url\(/i);
    expect(uiIconShapes(name).length, name).toBe(tags.length);
  }
});

describe('no typed symbol where an icon says it', () => {
  const SYMBOLS = /[⋯✕←↑↓⠿★☆✓✔▲▼‹›]/u;
  /** Lines that keep one, each with why. */
  const KEPT: Record<string, RegExp> = {
    '../stats/tables.ts': /text: '✓'/, // "Everything logged", which goes in step R.5c
  };
  const code = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../testing/**'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const words = import.meta.glob<string>('../locales/*.json', { query: '?raw', import: 'default', eager: true });
  /** The code without its comments, whose lines keep their numbers. */
  const bare = (s: string) =>
    lf(s).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$|\s\/\/ .*$/gm, (c) => c.replace(/[^\n]/g, ''));

  test('in the code and in the words of both languages', () => {
    expect(Object.keys(code).length).toBeGreaterThan(100);
    expect(Object.keys(words)).toHaveLength(2);
    const found = Object.entries({ ...code, ...words }).flatMap(([file, text]) =>
      bare(text)
        .split('\n')
        .flatMap((line, i) =>
          (SYMBOLS.test(line) || /^\s*[×+−]\s*$/.test(line)) && !KEPT[file]?.test(line)
            ? [`${file}:${i + 1}: ${line.trim()}`]
            : [],
        ),
    );
    expect(found).toEqual([]);
  });
});
