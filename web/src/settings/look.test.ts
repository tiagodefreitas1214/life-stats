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
  html.removeAttribute('data-mode');
});

/** Run index.html's inline script, as a browser does while it reads the page. */
function runIndexScript(prefersDark: boolean) {
  const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1];
  if (!script) throw new Error('index.html has no inline script');
  window.matchMedia = (() => ({ matches: prefersDark, addEventListener: () => {} })) as never;
  new Function(script)();
}

test('the saved settings go on <html>, and a copy of the look is kept', () => {
  applySettings({ palette: 'ink-mint', mode: 'dark', textSize: 'large' });
  expect(html.getAttribute('data-palette')).toBe('ink-mint');
  expect(html.getAttribute('data-mode-pref')).toBe('dark');
  expect(html.getAttribute('data-text-size')).toBe('large');
  const copy = JSON.parse(localStorage.getItem(LOOK_KEY) ?? '{}') as Record<string, string>;
  expect(copy).toMatchObject({ 'data-palette': 'ink-mint', 'data-mode-pref': 'dark', 'data-text-size': 'large' });
});

test('index.html puts the copy back before the first frame, and works out the mode from it', () => {
  applySettings({ palette: 'coral-indigo', mode: 'dark' });
  for (const item of ALL_SETTINGS) html.removeAttribute(item.attr);
  runIndexScript(false);
  expect(html.getAttribute('data-palette')).toBe('coral-indigo');
  expect(html.getAttribute('data-mode')).toBe('dark');
});

test('with no copy, or a broken one, index.html starts in the default look', () => {
  localStorage.setItem(LOOK_KEY, '{not json');
  runIndexScript(true);
  expect(html.getAttribute('data-palette')).toBeNull(); // styles/tokens.css has the first palette's colours without one
  expect(html.getAttribute('data-mode')).toBe('dark'); // "System", and the system is dark
});

test('a copy kept before the four palettes changes nothing, and the default palette shows', () => {
  localStorage.setItem(LOOK_KEY, JSON.stringify({ 'data-style': 'graphite', 'data-dark-palette': 'plum' }));
  runIndexScript(true);
  expect(html.getAttribute('data-palette')).toBeNull();
  expect(html.getAttribute('data-mode')).toBe('dark');
  html.removeAttribute('data-style');
  html.removeAttribute('data-dark-palette');
});
