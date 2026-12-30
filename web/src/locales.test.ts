// The page's words in English and Spanish: both files have the same keys with the same {{placeholders}}, every key
// the code asks for exists, none is left unused, and Spanish writes numbers and dates the Spanish way.
import { afterEach, describe, expect, test } from 'vitest';
import { language, locale, resolveLanguage, setLanguage, t } from './i18n';
import en from './locales/en.json';
import es from './locales/es.json';
import { fmt, longDate, monthShort, plural } from './util';

type Tree = { [key: string]: string | Tree };

/** Every key as a dotted path, with its text. */
function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(tree)) {
    if (typeof v === 'string') out.set(prefix + k, v);
    else for (const [kk, vv] of flatten(v, prefix + k + '.')) out.set(kk, vv);
  }
  return out;
}
const EN = flatten(en);
const ES = flatten(es);
/** The {{placeholders}} a text fills, each once. A singular may leave out its count: "el día anterior". */
const placeholders = (key: string, text: string) =>
  [...new Set([...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!))]
    .filter((name) => !(key.endsWith('_one') && name === 'count'))
    .sort();
/** "count.day_one" → "count.day": the key the code asks for. */
const base = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, '');

test('English and Spanish have the same keys', () => {
  expect([...ES.keys()].sort()).toEqual([...EN.keys()].sort());
});

test('each text has the same placeholders in both languages', () => {
  for (const [key, text] of EN) expect(placeholders(key, ES.get(key) ?? ''), key).toEqual(placeholders(key, text));
});

test('every text is written, and counted words have both plural forms', () => {
  for (const [key, text] of [...EN, ...ES]) expect(text.trim(), key).not.toBe('');
  for (const key of EN.keys()) {
    if (key.endsWith('_one')) expect(EN.has(base(key) + '_other'), key).toBe(true);
  }
});

test('in Spanish a year goal has its own words, never those of the metrics', () => {
  const said = [...ES].filter(([key]) => /^(yearGoals\.|issue\.yearGoal)/.test(key));
  expect(said.length).toBeGreaterThan(20);
  expect(said.filter(([, text]) => /alcanzad|por detrás/i.test(text))).toEqual([]);
});

// ------------------------------------------------------------ the keys the code uses
const SOURCES = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}', '!./**/fixtures.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
const NAMESPACES = Object.keys(en);
/** Every quoted text in the code that starts with a namespace of en.json: a key, or the start of one ("range."). */
const used = Object.entries(SOURCES).flatMap(([file, code]) =>
  [...code.matchAll(/['"`]([a-zA-Z]+\.[\w. ]*)['"`]/g)]
    .map((m) => m[1]!)
    .filter((key) => NAMESPACES.includes(key.split('.')[0]!))
    .map((key) => ({ file, key })),
);
const known = new Set([...EN.keys()].map(base));

test('the code asks for keys', () => {
  expect(used.length).toBeGreaterThan(300);
});

test('every key the code asks for is in the locales', () => {
  for (const { file, key } of used) {
    const found = key.endsWith('.') ? [...known].some((k) => k.startsWith(key)) : known.has(key);
    expect(found, file + ': ' + key).toBe(true);
  }
});

test('every key in the locales is used', () => {
  const full = new Set(used.map((u) => u.key));
  const prefixes = [...full].filter((k) => k.endsWith('.'));
  for (const key of known) {
    expect(full.has(key) || prefixes.some((p) => key.startsWith(p)), key).toBe(true);
  }
});

// ------------------------------------------------------------ the language in use
afterEach(() => setLanguage('en'));

test('"system" is the first of English and Spanish in the browser, otherwise English', () => {
  expect(resolveLanguage('system', ['es-ES', 'en-GB'])).toBe('es');
  expect(resolveLanguage('system', ['pt-PT', 'en-US', 'es'])).toBe('en');
  expect(resolveLanguage('system', ['pt-BR', 'ES-mx'])).toBe('es');
  expect(resolveLanguage('system', ['de-DE'])).toBe('en');
  expect(resolveLanguage('system', [])).toBe('en');
  expect(resolveLanguage('es', ['en-GB'])).toBe('es');
  expect(resolveLanguage('en', ['es-ES'])).toBe('en');
});

test('the page speaks English until a language is set', () => {
  expect(language()).toBe('en');
  expect(locale()).toBe('en-GB');
  expect(t('tabs.today')).toBe('Log');
});

describe('in Spanish', () => {
  test('the words, the counted words and the locale change at once', () => {
    setLanguage('es');
    expect(language()).toBe('es');
    expect(locale()).toBe('es-ES');
    expect(t('tabs.today')).toBe('Registro');
    expect(plural(1, 'day')).toBe('1 día');
    expect(plural(3, 'day')).toBe('3 días');
    expect(t('weekday.count.5', { count: 2 })).toBe('2 sábados');
  });

  test('numbers are written the Spanish way: 4500, 45.000, 2,5', () => {
    setLanguage('es');
    expect(fmt(4500)).toBe('4500');
    expect(fmt(45000)).toBe('45.000');
    expect(fmt(2.5)).toBe('2,5');
    expect(fmt(-0.001)).toBe('0');
    setLanguage('en');
    expect(fmt(4500)).toBe('4,500');
    expect(fmt(2.5)).toBe('2.5');
  });

  test('dates are written the Spanish way', () => {
    setLanguage('es');
    expect(longDate('2026-12-07')).toBe('lunes, 7 de diciembre de 2026');
    expect(monthShort('2026-12')).toBe("dic '26");
  });
});
