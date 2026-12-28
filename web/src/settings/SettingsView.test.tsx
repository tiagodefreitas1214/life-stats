// @vitest-environment jsdom
// Settings as the user meets it: the first page, with a choice that shows at once and is saved, and the old value back
// when saving fails; and its lines, which say what each one holds and open a screen of their own.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DataFiles, setDataFiles } from '../backup/files';
import { putLists, putMetric, setDefinitions } from '../data';
import { memoryDriver } from '../db/memory';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { ALL_SETTINGS, optionLabel, settingLabel, shownOptions } from './options';
import { startSettings } from './screens';
import { SettingsView } from './SettingsView';

const root = document.documentElement;
let repo: MemoryRepository;

beforeEach(async () => {
  for (const name of root.getAttributeNames()) if (name.startsWith('data-')) root.removeAttribute(name);
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
  setDataFiles(new DataFiles(await memoryDriver()));
  window.applyMode = vi.fn();
  window.scrollTo = vi.fn();
  startSettings({ view: 'settings' });
});

afterEach(() => {
  delete window.applyMode;
  vi.unstubAllGlobals();
});

const draw = () => render(<SettingsView open />);
const group = (name: string) => screen.getByRole('radiogroup', { name });
const checked = (name: string) => (within(group(name)).getByRole('radio', { checked: true }) as HTMLInputElement).value;
const status = () => screen.getByRole('status');

/** Press a choice and wait until the page has said how saving went. */
async function choose(groupName: string, choice: string | RegExp) {
  fireEvent.click(within(group(groupName)).getByRole('radio', { name: choice }));
  await waitFor(() => expect(status().textContent).not.toMatch(/^(|Saving…)$/));
}

/** The first page's lines: what each is, and what it says it holds. */
const lines = () =>
  [...document.querySelectorAll<HTMLElement>('[data-screen]')].map((l) => [
    l.dataset.screen,
    l.querySelector('b')!.textContent,
    l.querySelector('b')!.nextElementSibling!.textContent,
  ]);
const line = (name: string) => document.querySelector<HTMLElement>(`[data-screen="${name}"]`)!;
/** A phone's width, as the page asks for it. */
const onAPhone = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width: 640px'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

test('the first page: how the app looks, then a line for each list and for the data', () => {
  draw();
  expect(screen.getByRole('heading', { name: 'Settings', level: 2 })).toBeTruthy();
  expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-labelledby'))).toEqual([
    'set-look',
    'set-yours',
    'set-data',
  ]);
  expect(ALL_SETTINGS.map((s) => s.key)).toEqual(['palette', 'mode', 'textSize', 'language']);
  expect(screen.getAllByRole('radiogroup').map((g) => g.getAttribute('aria-label'))).toEqual(
    ALL_SETTINGS.map(settingLabel),
  );
  expect(lines()).toEqual([
    ['metrics', 'Metrics and categories', '8 metrics in 2 categories'],
    ['lists', 'Lists', 'None'],
    ['paused', 'Paused', 'None'],
    ['archived', 'Archived', 'None'],
    ['deleted', 'Deleted', 'None'],
    ['export', 'Export a copy', 'Everything, the days or the timeline'],
    ['import', 'Import', 'From a copy of yours'],
  ]);
});

test('a setting shown in its own order still offers exactly its values, each with its name', () => {
  draw();
  for (const s of ALL_SETTINGS) {
    const shown = shownOptions(s);
    expect(shown.map((o) => o.value).sort()).toEqual(s.options.map((o) => o.value).sort());
    for (const o of shown) {
      const radio = within(group(settingLabel(s))).getByRole('radio', { name: optionLabel(s, o) });
      expect((radio as HTMLInputElement).value).toBe(o.value);
    }
  }
  const sizes = within(group('Text size')).getAllByRole('radio') as HTMLInputElement[];
  expect(sizes.map((r) => r.value)).toEqual(['small', 'normal', 'large']);
  expect(checked('Text size')).toBe('normal');
});

test('the text size goes on <html> and is saved', async () => {
  draw();
  await choose('Text size', 'Large');
  expect(root.getAttribute('data-text-size')).toBe('large');
  expect(await repo.getSettings()).toMatchObject({ textSize: 'large' });
});

test('the values on <html> are checked, and the default where there is none', () => {
  root.setAttribute('data-palette', 'green-amber');
  draw();
  expect(checked('Colours')).toBe('green-amber');
  expect(checked('Light or dark')).toBe('system');
  expect(checked('Text size')).toBe('normal');
  expect(status().textContent).toBe('');
});

test('a choice goes on <html> at once, is checked, and is saved', async () => {
  draw();
  await choose('Colours', 'Ink & mint');
  expect(root.getAttribute('data-palette')).toBe('ink-mint');
  expect(checked('Colours')).toBe('ink-mint');
  expect(status().textContent).toBe('Saved');
  expect((await repo.getSettings()).palette).toBe('ink-mint');
});

test('the mode in use is worked out by index.html after a change; a palette needs no working out', async () => {
  draw();
  await choose('Light or dark', 'Dark');
  expect(root.getAttribute('data-mode-pref')).toBe('dark');
  expect(window.applyMode).toHaveBeenCalledTimes(1);
  await choose('Colours', 'Coral & indigo');
  expect(window.applyMode).toHaveBeenCalledTimes(1);
});

test('each palette is a card in its own two colours; a phone writes only its first word', () => {
  onAPhone();
  draw();
  const cards = [...group('Colours').querySelectorAll<HTMLElement>('.palette')];
  expect(cards.map((c) => c.querySelector('b')!.textContent)).toEqual(['Blue', 'Coral', 'Green', 'Ink']);
  expect(cards.map((c) => [...c.querySelectorAll('i')].map((i) => i.dataset.palette))).toEqual(
    ['blue-violet', 'coral-indigo', 'green-amber', 'ink-mint'].map((p) => [p, p]),
  );
  // Its whole name is still what a screen reader says.
  expect(within(group('Colours')).getByRole('radio', { name: 'Blue & violet' })).toBeTruthy();
});

test('choosing the value already chosen saves nothing', async () => {
  const save = vi.spyOn(repo, 'saveSettings');
  draw();
  fireEvent.click(within(group('Light or dark')).getByRole('radio', { name: 'System' }));
  await act(async () => {});
  expect(save).not.toHaveBeenCalled();
  expect(status().textContent).toBe('');
});

test('when saving fails, the old value comes back and the page says why', async () => {
  vi.spyOn(repo, 'saveSettings').mockRejectedValue(new Error('the disk is full'));
  root.setAttribute('data-palette', 'green-amber');
  draw();
  await choose('Colours', 'Ink & mint');
  expect(status().textContent).toBe('Not saved: the disk is full');
  expect(root.getAttribute('data-palette')).toBe('green-amber');
  expect(checked('Colours')).toBe('green-amber');
});

// ── The lines and their screens ─────────────────────────────────────────────────────────────────────────────────

test('each line opens its screen, with the focus on its name and its address; and back, on the line', async () => {
  draw();
  for (const [name, title] of lines()) {
    act(() => line(name!).click());
    const heading = screen.getByRole('heading', { name: title!, level: 2 });
    expect(document.activeElement).toBe(heading);
    expect(location.hash).toBe('#settings&screen=' + name);
    expect(screen.queryByRole('heading', { name: 'Settings', level: 2 })).toBeNull();
    // The app's Back and Forward are App's; here the way back is only that the address changed.
    act(() => startSettings({ view: 'settings' }));
    expect(document.activeElement).toBe(line(name!));
  }
});

test('a screen has only what is its own; “New list” is beside its name once there is a list', async () => {
  draw();
  act(() => line('metrics').click());
  expect(screen.getByRole('searchbox')).toBeTruthy();
  act(() => startSettings({ view: 'settings', screen: 'lists' }));
  expect(screen.queryByRole('searchbox')).toBeNull();
  const button = () => screen.getByRole('button', { name: 'New list' });
  expect(button().closest('.set-head')).toBeNull(); // with none, it is under what a list is
  await repo.createList({ name: 'Morning', metrics: [] });
  const { lists } = await repo.getDefinitions();
  act(() => putLists(lists));
  expect(button().closest('.set-head')).not.toBeNull();
});

test('the lines say how many are paused, archived and deleted, and when the next is erased', async () => {
  await repo.saveValues('2026-12-06', { [metricId('coffee')]: { value: 2 } });
  await repo.createList({ name: 'Morning', metrics: [metricId('sleep')] });
  await repo.pause({ metric: metricId('gym') }, '2026-12-08', '2026-12-10');
  await repo.deleteMetric(metricId('coffee'), 'Coffee');
  await repo.setArchived(metricId('anger'), true);
  setDefinitions(await repo.getDefinitions());
  draw();
  const held = () => Object.fromEntries(lines().map(([name, , text]) => [name, text]));
  expect(held()).toMatchObject({
    metrics: '6 metrics in 2 categories',
    lists: '1 list: Morning',
    paused: '1 metric',
    archived: '1 metric',
    deleted: '1 metric, erased on 15 December',
  });
  // Archived again from another place: the line says it without anything else being done.
  const gone = await repo.setArchived(metricId('happy'), true);
  act(() => putMetric(gone));
  expect(held().archived).toBe('2 metrics');
});

test('on a phone the archived and the deleted ones share a line, and a screen with each under its name', async () => {
  onAPhone();
  await repo.deleteMetric(metricId('coffee'));
  setDefinitions(await repo.getDefinitions());
  draw();
  expect(lines().map(([name]) => name)).toEqual(['metrics', 'lists', 'paused', 'archived', 'export', 'import']);
  expect(lines()[3]).toEqual(['archived', 'Archived and deleted', 'Deleted: 1 metric, erased on 15 December']);
  // The address of either of the two leads to it.
  for (const name of ['archived', 'deleted']) {
    act(() => startSettings({ view: 'settings', screen: name }));
    expect(screen.getByRole('heading', { name: 'Archived and deleted' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Deleted' })).getByText('Coffee')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Archived' })).toBeTruthy();
    act(() => startSettings({ view: 'settings' }));
    expect(document.activeElement).toBe(line('archived'));
  }
});

test('without files (the demo of another version) there is nothing to export or import', () => {
  setDataFiles(null);
  draw();
  expect(lines().map(([name]) => name)).not.toContain('export');
  act(() => startSettings({ view: 'settings', screen: 'import' }));
  expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
});
