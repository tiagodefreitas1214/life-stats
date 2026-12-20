// @vitest-environment jsdom
// The look on the first frame: the saved settings go on <html> and a copy is kept, and index.html's own script puts
// that copy back on <html> before anything else runs, so a dark page starts dark.
import { afterEach, expect, test } from 'vitest';
import indexHtml from '../../index.html?raw';
import { ALL_SETTINGS } from './options';
import { LOOK_KEY, applySettings } from './look';

const html = document.documentElement;

afterEach(() => {
  localStorage.clear();
  for (const item of ALL_SETTINGS) html.removeAttribute(item.attr);
  for (const attr of ['data-mode', 'data-palette']) html.removeAttribute(attr);
});

/** Run index.html's inline script, as a browser does while it reads the page. */
function runIndexScript(prefersDark: boolean) {
  const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1];
  if (!script) throw new Error('index.html has no inline script');
  window.matchMedia = (() => ({ matches: prefersDark, addEventListener: () => {} })) as never;
  new Function(script)();
}

test('the saved settings go on <html>, and a copy of the look is kept', () => {
  applySettings({ style: 'graphite', mode: 'dark', textSize: 'large', metricView: 'rows' });
  expect(html.getAttribute('data-style')).toBe('graphite');
  expect(html.getAttribute('data-mode-pref')).toBe('dark');
  expect(html.getAttribute('data-text-size')).toBe('large');
  const copy = JSON.parse(localStorage.getItem(LOOK_KEY) ?? '{}') as Record<string, string>;
  expect(copy).toMatchObject({ 'data-style': 'graphite', 'data-mode-pref': 'dark', 'data-metric-view': 'rows' });
});

test('index.html puts the copy back before the first frame, and works out the mode from it', () => {
  applySettings({ style: 'daylight', mode: 'dark', darkPalette: SECOND_DARK_PALETTE });
  for (const item of ALL_SETTINGS) html.removeAttribute(item.attr);
  runIndexScript(false);
  expect(html.getAttribute('data-style')).toBe('daylight');
  expect(html.getAttribute('data-mode')).toBe('dark');
  expect(html.getAttribute('data-palette')).toBe(SECOND_DARK_PALETTE);
});

test('with no copy, or a broken one, index.html starts in the default look', () => {
  localStorage.setItem(LOOK_KEY, '{not json');
  runIndexScript(true);
  expect(html.getAttribute('data-style')).toBeNull();
  expect(html.getAttribute('data-mode')).toBe('dark'); // "Match system", and the system is dark
});

const SECOND_DARK_PALETTE = ALL_SETTINGS.find((s) => s.key === 'darkPalette')?.options[1]?.value ?? 'default';
