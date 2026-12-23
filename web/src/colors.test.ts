// The colours of metrics and categories (step 5.8b): one place for the set (colors.ts), one shade per mode in
// style.css, the five category colours as the first five, words for each in both languages, and a metric's colour
// worked out as its own, else its category's, else its category's place. Their contrast in every look is checked in
// the real browser (e2e/colors.spec.ts).
import { describe, expect, test } from 'vitest';
import { COLORS, colorLabel, colorVar, isColor } from './colors';
import { catOf, catVars, categoryColor, colorOf, metricVars } from './data';
import en from './locales/en.json';
import es from './locales/es.json';
import raw from './style.css?raw';
import { defOf, seedStore } from './testing/fixtures';
import { categoryId } from './testing/local';

// Checked out with Windows line endings on Windows, Unix ones elsewhere.
const css = raw.replace(/\r\n/g, '\n');

/** The declarations of the rule with exactly this selector list. */
function rule(selector: string): string {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const at = plain.indexOf(selector + ' {');
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return plain.slice(at, plain.indexOf('}', at));
}

describe('the set', () => {
  test('eight colours, each with its shade in light and in dark mode, and set nowhere else', () => {
    expect(COLORS).toHaveLength(8);
    const light = rule(":root,\n[data-mode='light']");
    const dark = rule("[data-mode='dark']");
    for (const name of COLORS) {
      expect(light, name).toMatch(new RegExp(`--color-${name}: #[0-9a-f]{6};`));
      expect(dark, name).toMatch(new RegExp(`--color-${name}: #[0-9a-f]{6};`));
      // One shade per mode: no style or palette sets its own.
      expect(css.match(new RegExp(`--color-${name}:`, 'g')), name).toHaveLength(2);
    }
    // And no colour beyond the set: e2e/colors.spec.ts checks every colour the style sheet declares.
    const declared = new Set([...css.matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]));
    expect([...declared].sort()).toEqual([...COLORS].sort());
  });

  test('a category’s colour by its place is one of the first five, in both modes', () => {
    for (const mode of [rule(":root,\n[data-mode='light']"), rule("[data-mode='dark']")]) {
      COLORS.slice(0, 5).forEach((name, i) => expect(mode).toContain(`--cat-${i + 1}: var(--color-${name});`));
    }
    expect(css.match(/--cat-[1-5]:/g)).toHaveLength(10);
  });

  test('each has its name in English and Spanish; a name is a token, never a hex value', () => {
    for (const name of COLORS) {
      expect((en.color as Record<string, string>)[name], name).toBeTruthy();
      expect((es.color as Record<string, string>)[name], name).toBeTruthy();
      expect(name).toMatch(/^[a-z]+$/);
    }
    expect(colorLabel('teal')).toBe('Teal');
    expect(colorVar('teal')).toBe('var(--color-teal)');
    expect(isColor('teal') && !isColor('#336699') && !isColor('a-later-colour') && !isColor(null)).toBe(true);
  });
});

describe('a metric’s colour', () => {
  test('its own; else its category’s own; else its category’s place; "Other" is muted', () => {
    seedStore({
      define: (rows) => {
        rows.metrics.find((m) => m.name === 'Sleep')!.color = 'teal';
        rows.categories.find((c) => c.id === categoryId('mood'))!.color = 'gold';
        rows.metrics.find((m) => m.name === 'Coffee')!.category_id = null;
      },
    });
    expect(colorOf(defOf('sleep'))).toBe('var(--color-teal)');
    expect(metricVars(defOf('sleep'))).toEqual({ '--cat': 'var(--color-teal)' });
    expect(colorOf(defOf('happy'))).toBe('var(--color-gold)'); // Mood's own
    expect(colorOf(defOf('gym'))).toBe(catVars(catOf(defOf('gym')))['--cat']);
    expect(colorOf(defOf('gym'))).toMatch(/^var\(--cat-[1-5]\)$/);
    expect(colorOf(defOf('coffee'))).toBe('var(--muted)'); // in "Other"
    expect(categoryColor(null)).toBe('var(--muted)');
  });

  test('a name this version doesn’t know falls back to the category’s colour', () => {
    seedStore({ define: (rows) => void (rows.metrics.find((m) => m.name === 'Sleep')!.color = 'a-later-colour') });
    expect(colorOf(defOf('sleep'))).toBe(catVars(catOf(defOf('sleep')))['--cat']);
  });

  test('a metric not saved yet takes its category’s colour from its category id', () => {
    seedStore();
    const draft = structuredClone(defOf('gym'));
    draft.metric.id = 'not-saved-yet';
    draft.metric.category_id = categoryId('mood');
    expect(colorOf(draft)).toBe(categoryColor(categoryId('mood')));
  });
});
