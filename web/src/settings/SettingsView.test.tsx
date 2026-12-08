// @vitest-environment jsdom
// The Settings tab as the user meets it: a radio group per setting, a choice that shows at once and is saved, and the
// old value back when saving fails.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { setRepository, setWeekStart, weekStart } from '../data';
import { memoryRepository } from '../repository/fixtures';
import type { MemoryRepository } from '../repository/memory';
import { ALL_SETTINGS, settingLabel, shownOptions } from './options';
import { SettingsView } from './SettingsView';

const root = document.documentElement;
let repo: MemoryRepository;

beforeEach(() => {
  for (const name of root.getAttributeNames()) if (name.startsWith('data-')) root.removeAttribute(name);
  repo = memoryRepository();
  setRepository(repo);
  window.applyMode = vi.fn();
});

afterEach(() => {
  cleanup();
  delete window.applyMode;
  setWeekStart('monday');
});

const group = (name: string) => screen.getByRole('radiogroup', { name });
const checked = (name: string) => within(group(name)).getByRole('radio', { checked: true });
const status = () => screen.getByRole('status');

/** Click a choice and wait until the page has said how saving went. */
async function choose(groupName: string, choice: string | RegExp) {
  fireEvent.click(within(group(groupName)).getByRole('radio', { name: choice }));
  await waitFor(() => expect(status().textContent).not.toMatch(/^(|Saving…)$/));
}

test('a radio group per setting, named by its label, in Appearance, Layout, Reading and Language', () => {
  render(<SettingsView />);
  expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Appearance' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Layout' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Reading' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Language' })).toBeTruthy();
  expect(screen.getAllByRole('radiogroup').map((g) => g.getAttribute('aria-labelledby'))).toEqual(
    ALL_SETTINGS.map((s) => 'label-' + s.key),
  );
  for (const s of ALL_SETTINGS) {
    expect(within(group(settingLabel(s))).getAllByRole('radio')).toHaveLength(s.options.length);
  }
});

test('a setting shown in its own order still offers exactly its values', () => {
  for (const s of ALL_SETTINGS) {
    expect(
      shownOptions(s)
        .map((o) => o.value)
        .sort(),
    ).toEqual(s.options.map((o) => o.value).sort());
  }
  render(<SettingsView />);
  expect(
    within(group('Text size'))
      .getAllByRole('radio')
      .map((r) => r.textContent),
  ).toEqual(['Small', 'Normal', 'Large']);
  expect(checked('Text size').textContent).toBe('Normal');
  expect(checked('Font').textContent).toBe('The style’s own');
  expect(checked('Week starts on').textContent).toBe('Monday');
});

test('the reading settings go on <html>, and a week start reaches every view that counts weeks', async () => {
  render(<SettingsView />);
  await choose('Text size', 'Large');
  expect(root.getAttribute('data-text-size')).toBe('large');
  await choose('Font', 'Newsreader');
  expect(root.getAttribute('data-font')).toBe('newsreader');
  expect(weekStart()).toBe('monday');
  await choose('Week starts on', 'Sunday');
  expect(root.getAttribute('data-week-start')).toBe('sunday');
  expect(weekStart()).toBe('sunday');
  expect(await repo.getSettings()).toMatchObject({ textSize: 'large', font: 'newsreader', weekStart: 'sunday' });
});

test('the values on <html> are checked, and the default where there is none', () => {
  root.setAttribute('data-style', 'graphite');
  root.setAttribute('data-accent', 'teal');
  render(<SettingsView />);
  expect(checked('Style').textContent).toContain('Graphite');
  expect(checked('Accent').textContent).toBe('Teal');
  expect(checked('Light or dark').textContent).toBe('Match system');
  expect(checked('Metrics').textContent).toContain('Metric cards');
  expect(status().textContent).toBe('');
});

test('a choice goes on <html> at once, is checked, and is saved', async () => {
  render(<SettingsView />);
  await choose('Style', /Daylight/);
  expect(root.getAttribute('data-style')).toBe('daylight');
  expect(checked('Style').textContent).toContain('Daylight');
  expect(status().textContent).toBe('✓ Saved');
  expect((await repo.getSettings()).style).toBe('daylight');
});

test('the mode and the palettes are resolved by index.html after a change; the others need no resolving', async () => {
  render(<SettingsView />);
  await choose('Light or dark', 'Dark');
  expect(root.getAttribute('data-mode-pref')).toBe('dark');
  await choose('Dark palette', /Plum/);
  expect(root.getAttribute('data-dark-palette')).toBe('plum');
  expect(window.applyMode).toHaveBeenCalledTimes(2);
  await choose('Accent', 'Rose');
  expect(window.applyMode).toHaveBeenCalledTimes(2);
});

test('the previews follow the chosen style, palettes and accent where they do not fix their own', async () => {
  render(<SettingsView />);
  await choose('Style', /Graphite/);
  await choose('Light palette', /Sand/);
  await choose('Dark palette', /Espresso/);
  await choose('Accent', 'Forest');
  const halves = (setting: string) => [...group(setting).querySelectorAll<HTMLElement>('.sp')];
  // A style's previews fix the style and follow the palettes.
  expect(halves('Style').map((h) => [h.dataset.style, h.dataset.mode, h.dataset.palette])).toEqual([
    ['fieldnotes', 'light', 'sand'],
    ['fieldnotes', 'dark', 'espresso'],
    ['graphite', 'light', 'sand'],
    ['graphite', 'dark', 'espresso'],
    ['daylight', 'light', 'sand'],
    ['daylight', 'dark', 'espresso'],
  ]);
  // A palette's previews fix the palette and follow the style.
  expect(halves('Dark palette').map((h) => [h.dataset.style, h.dataset.mode, h.dataset.palette])).toEqual([
    ['graphite', 'dark', 'default'],
    ['graphite', 'dark', 'midnight'],
    ['graphite', 'dark', 'espresso'],
    ['graphite', 'dark', 'plum'],
  ]);
  const all = [...document.querySelectorAll<HTMLElement>('.sp')];
  expect(all).toHaveLength(6 + 3 + 4);
  expect(new Set(all.map((h) => h.dataset.accent))).toEqual(new Set(['forest']));
});

test('choosing the value already chosen saves nothing', async () => {
  const save = vi.spyOn(repo, 'saveSettings');
  render(<SettingsView />);
  fireEvent.click(within(group('Light or dark')).getByRole('radio', { name: 'Match system' }));
  await act(async () => {});
  expect(save).not.toHaveBeenCalled();
  expect(status().textContent).toBe('');
});

test('when saving fails, the old value comes back and the page says why', async () => {
  vi.spyOn(repo, 'saveSettings').mockRejectedValue(new Error("can't reach the tracker server"));
  root.setAttribute('data-accent', 'amber');
  render(<SettingsView />);
  await choose('Accent', 'Ink');
  expect(status().textContent).toBe("Not saved: can't reach the tracker server");
  expect(root.getAttribute('data-accent')).toBe('amber');
  expect(checked('Accent').textContent).toBe('Amber');
});
