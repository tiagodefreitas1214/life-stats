// @vitest-environment jsdom
// The Settings tab as the user meets it: a radio group per setting, a choice that shows at once and is saved, and the
// old value back when saving fails.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { MemoryRepository } from '../repository/memory';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { ALL_SETTINGS, settingLabel, shownOptions } from './options';
import { SettingsView } from './SettingsView';

const root = document.documentElement;
let repo: MemoryRepository;

beforeEach(() => {
  for (const name of root.getAttributeNames()) if (name.startsWith('data-')) root.removeAttribute(name);
  repo = memoryRepository();
  seedStore({ repository: repo });
  window.applyMode = vi.fn();
});

afterEach(() => {
  delete window.applyMode;
});

const group = (name: string) => screen.getByRole('radiogroup', { name });
const checked = (name: string) => within(group(name)).getByRole('radio', { checked: true });
const status = () => screen.getByRole('status');

/** Click a choice and wait until the page has said how saving went. */
async function choose(groupName: string, choice: string | RegExp) {
  fireEvent.click(within(group(groupName)).getByRole('radio', { name: choice }));
  await waitFor(() => expect(status().textContent).not.toMatch(/^(|Saving…)$/));
}

test('a radio group per setting, named by its label, in Appearance, Reading and Language', () => {
  render(<SettingsView />);
  expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Appearance' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Reading' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Language' })).toBeTruthy();
  expect(ALL_SETTINGS.map((s) => s.key)).toEqual(['palette', 'mode', 'textSize', 'language']);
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
});

test('the text size goes on <html> and is saved', async () => {
  render(<SettingsView />);
  await choose('Text size', 'Large');
  expect(root.getAttribute('data-text-size')).toBe('large');
  expect(await repo.getSettings()).toMatchObject({ textSize: 'large' });
});

test('the values on <html> are checked, and the default where there is none', () => {
  root.setAttribute('data-palette', 'green-amber');
  render(<SettingsView />);
  expect(checked('Colours').textContent).toContain('Green & amber');
  expect(checked('Light or dark').textContent).toBe('Match system');
  expect(checked('Text size').textContent).toBe('Normal');
  expect(status().textContent).toBe('');
});

test('a choice goes on <html> at once, is checked, and is saved', async () => {
  render(<SettingsView />);
  await choose('Colours', /Ink & mint/);
  expect(root.getAttribute('data-palette')).toBe('ink-mint');
  expect(checked('Colours').textContent).toContain('Ink & mint');
  expect(status().textContent).toBe('✓ Saved');
  expect((await repo.getSettings()).palette).toBe('ink-mint');
});

test('the mode in use is worked out by index.html after a change; a palette needs no working out', async () => {
  render(<SettingsView />);
  await choose('Light or dark', 'Dark');
  expect(root.getAttribute('data-mode-pref')).toBe('dark');
  expect(window.applyMode).toHaveBeenCalledTimes(1);
  await choose('Colours', /Coral & indigo/);
  expect(window.applyMode).toHaveBeenCalledTimes(1);
});

test('each palette is shown in its own colours, light beside dark', () => {
  render(<SettingsView />);
  const halves = [...group('Colours').querySelectorAll<HTMLElement>('.sp')];
  expect(halves.map((h) => [h.dataset.palette, h.dataset.mode])).toEqual(
    ['blue-violet', 'coral-indigo', 'green-amber', 'ink-mint'].flatMap((p) => [
      [p, 'light'],
      [p, 'dark'],
    ]),
  );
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
  root.setAttribute('data-palette', 'green-amber');
  render(<SettingsView />);
  await choose('Colours', /Ink & mint/);
  expect(status().textContent).toBe("Not saved: can't reach the tracker server");
  expect(root.getAttribute('data-palette')).toBe('green-amber');
  expect(checked('Colours').textContent).toContain('Green & amber');
});
