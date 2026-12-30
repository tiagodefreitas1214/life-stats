// The icons copied from Lucide (ADR 0017): the notices its licence asks for, kept in the repository and shipped in
// the built page; files with nothing but shapes; a name and search words for each in both languages; and the search.
import { describe, expect, test } from 'vitest';
import { searchable } from '../text';
import en from '../locales/en.json';
import es from '../locales/es.json';
import notices from '../../public/third-party-notices.txt?raw';
import licence from './lucide/LICENSE?raw';
import {
  fittingIcon,
  ICONS,
  iconFile,
  iconFiles,
  iconShapes,
  LIKELY_ICONS,
  likelyIcons,
  searchIcons,
  shapesOf,
} from './icons';
import { UI_ICONS, uiIconFile } from './interface';

const ISC = 'Copyright (c) 2026 Lucide Icons and Contributors';
const MIT = 'Copyright (c) 2013-present Cole Bemis';
const lf = (s: string) => s.replace(/\r\n/g, '\n');

test('Lucide’s licence is kept verbatim beside the icons and in the notices the built page ships', () => {
  for (const text of [licence, notices]) {
    expect(text).toContain(ISC);
    expect(text).toContain(MIT);
    expect(text).toContain('copyright notice and this permission notice appear in all copies');
  }
  expect(lf(notices)).toContain(lf(licence)); // the whole licence, not a summary of it
  expect(notices).toContain('release 1.96.0');
});

test('every icon offered has its file, and every file is offered', () => {
  expect([...iconFiles()].sort()).toEqual([...ICONS].sort());
  expect(new Set(ICONS).size).toBe(ICONS.length);
  expect(ICONS.length).toBeGreaterThanOrEqual(55);
});

test('each file is a 24 × 24 line drawing in the text’s colour, with nothing but shapes', () => {
  for (const name of ICONS) {
    const svg = lf(iconFile(name)!);
    const root = svg.slice(0, svg.indexOf('>') + 1);
    for (const attr of [
      'viewBox="0 0 24 24"',
      'fill="none"',
      'stroke="currentColor"',
      'stroke-width="2"',
      'stroke-linecap="round"',
      'stroke-linejoin="round"',
    ]) {
      expect(root, name).toContain(attr);
    }
    const inner = svg.slice(root.length, svg.lastIndexOf('</svg>'));
    // Every element is one of the four shapes, closed in place: no script, style, link, image or text.
    expect(
      inner.match(/<[a-zA-Z]+/g)!.every((tag) => /^<(path|circle|line|rect)$/.test(tag)),
      name,
    ).toBe(true);
    expect(inner, name).not.toMatch(/href|on[a-z]+=|style|url\(/i);
    expect(shapesOf(svg).length, name).toBe(inner.match(/<[a-zA-Z]+/g)!.length);
  }
});

test('a shape keeps every attribute of its file: a line without its ends would draw nothing', () => {
  for (const name of [...ICONS, ...UI_ICONS]) {
    const svg = iconFile(name) ?? uiIconFile(name)!;
    const inner = svg.slice(svg.indexOf('>') + 1);
    const kept = shapesOf(svg).flatMap((s) => Object.entries(s.attrs).map(([k, value]) => `${k}="${value}"`));
    expect(kept, name).toEqual(inner.match(/[\w-]+="[^"]*"/g));
  }
  expect(shapesOf('<line x1="12" x2="12" y1="8" y2="12" />')).toEqual([
    { tag: 'line', attrs: { x1: '12', x2: '12', y1: '8', y2: '12' } },
  ]);
});

test('each icon has a name and search words in English and Spanish', () => {
  for (const name of ICONS) {
    for (const words of [en.icons, es.icons]) {
      const own = (words as Record<string, { label: string; words: string }>)[name];
      expect(own?.label, name).toBeTruthy();
      expect(own?.words, name).toBeTruthy();
    }
  }
  expect(Object.keys(en.icons).sort()).toEqual([...ICONS].sort());
});

test('a name this version doesn’t offer has no shapes, and is drawn as nothing', () => {
  expect(iconShapes('moon')!.length).toBeGreaterThan(0);
  expect(iconShapes('a-later-icon')).toBeNull();
  expect(iconShapes(null)).toBeNull();
});

describe('the search', () => {
  test('finds by a word in either language, whatever the page speaks', () => {
    expect(searchIcons('sleep')).toContain('moon');
    expect(searchIcons('sueño')).toContain('moon');
    expect(searchIcons('gimnasio')).toEqual(['dumbbell']);
    expect(searchIcons('Gym')).toEqual(['dumbbell']);
  });

  test('ignores case and accents, and wants every word typed', () => {
    expect(searchIcons('SUENO')).toEqual(searchIcons('sueño'));
    expect(searchIcons('cafe')).toContain('coffee');
    expect(searchIcons('screen time')).toEqual(['smartphone', 'tv', 'monitor']);
    expect(searchable('  Café  con\tleche ')).toBe('cafe con leche');
  });

  test('nothing typed: every icon, in order; nothing found: none', () => {
    expect(searchIcons('  ')).toEqual([...ICONS]);
    expect(searchIcons('zzzz')).toEqual([]);
  });
});

describe('the eight icons before all of them', () => {
  test('the chosen one, then those the name says, first the ones named so, then the list’s own order', () => {
    expect(likelyIcons('Guitar practice', 'pill').slice(0, 3)).toEqual(['pill', 'guitar', 'eighth-notes']);
    expect(likelyIcons('Clase de guitarra', null)[0]).toBe('guitar'); // whatever the page speaks
    expect(likelyIcons('Reading', null)[0]).toBe('book-open');
    expect(likelyIcons('Leer', null)).toContain('book-open');
    expect(likelyIcons('Café', null)[0]).toBe('coffee');
    expect(likelyIcons('gym', null)[0]).toBe('dumbbell');
  });

  test('a name that says no icon gets the first of the list, and small words find none', () => {
    const start = ICONS.slice(0, LIKELY_ICONS);
    for (const name of ['', 'Zzzz', 'de la', 'to the', '???', '12'])
      expect(likelyIcons(name, null), name).toEqual(start);
    expect(likelyIcons('Zzzz', 'a-later-icon')).toEqual(start);
  });

  test('the one that fits a name best is the first of those it says, or none', () => {
    expect(fittingIcon('Read 12 books')).toBe('book-open');
    expect(fittingIcon('Leer 12 libros')).toBe('book-open');
    expect(fittingIcon('Zzzz')).toBeNull();
    expect(fittingIcon('')).toBeNull();
  });

  test('always eight, each once, for any name and any icon chosen', () => {
    const names = Object.values(en.icons).flatMap((i) => [i.label, i.words]);
    for (const name of names)
      for (const chosen of [null, 'moon', ICONS.at(-1)!]) {
        const eight = likelyIcons(name, chosen);
        expect(new Set(eight).size, name).toBe(LIKELY_ICONS);
        if (chosen) expect(eight[0], name).toBe(chosen);
      }
  });
});
