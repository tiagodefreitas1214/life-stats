// @vitest-environment jsdom
// The welcome screen (steps 5.13b and R.4e), on the fake repository with nothing in it yet: the page opens on it, without
// the tabs; the look and the language chosen there are saved, and Settings has them; a template's card opens the creator filled in on
// its last screen, and its Save makes the database the user's: the tabs come, and the Log shows the new card. The page
// starts once per module load (as it does in a browser), so this is one test, and the file runs on fresh modules, in
// vite.config.ts's whole-page project.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { App } from '../App';
import { origin, setOrigin, setRepository } from '../data';
import { setLanguage } from '../i18n';
import { MemoryRepository } from '../repository/memory';
import { SETTING_OPTIONS } from '../settings/options';
import { registerNav } from '../nav';
import { fakeToday } from '../testing/clock';
import { DEFAULT_SETTINGS, TEST_PROFILE, testRows } from '../testing/fixtures';

test('a new database opens on the welcome screen; its language and a template lead to the first card', async () => {
  fakeToday('2026-12-08');
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // jsdom has none: less motion
  const repo = new MemoryRepository({
    definitions: testRows({ metrics: [] }),
    settings: DEFAULT_SETTINGS,
    settingOptions: SETTING_OPTIONS,
    profileId: TEST_PROFILE,
    origin: 'new',
  });
  setRepository(repo);
  setOrigin(await repo.getOrigin());
  registerNav({ showView: vi.fn(), saveHash: () => {} });
  render(<App repo={repo} />);

  expect(await screen.findByRole('heading', { name: 'What would you like to understand?', level: 1 })).toBeTruthy();
  const welcome = within(document.querySelector<HTMLElement>('section.welcome')!);
  expect(welcome.getByRole('button', { name: 'Create your own' }).className).toContain('btn-main');
  expect(welcome.getByRole('button', { name: 'Look around with made-up days' })).toBeTruthy();
  expect(welcome.getByText('Import a copy').querySelector('input[type=file]')).toBeTruthy();
  expect(screen.queryByRole('tablist')).toBeNull();
  expect(screen.queryByRole('note')).toBeNull(); // not the demo
  for (const group of ['Body', 'Mind', 'Habits', 'Cut down'])
    expect(screen.getByRole('group', { name: group })).toBeTruthy();

  // At its end, the language, the palette, and light or dark: the choices Settings has, in the same words.
  const choices = () => welcome.getAllByRole('radiogroup').map((g) => g.id || g.getAttribute('aria-labelledby'));
  expect(choices()).toEqual(['welcome-label-language', 'welcome-label-palette', 'welcome-label-mode']);
  await act(async () => fireEvent.click(welcome.getByRole('radio', { name: /^Ink & mint/ })));
  await act(async () => fireEvent.click(welcome.getByRole('radio', { name: 'Dark' })));
  await act(async () => fireEvent.click(welcome.getByRole('radio', { name: 'Español' })));
  expect(screen.getByRole('heading', { name: '¿Qué te gustaría entender?', level: 1 })).toBeTruthy();
  expect(await repo.getSettings()).toMatchObject({ language: 'es', palette: 'ink-mint', mode: 'dark' });
  const inSettings = (key: string) =>
    document.querySelector('#setting-' + key + ' [aria-checked="true"]')?.getAttribute('data-value');
  expect(['language', 'palette', 'mode'].map(inSettings)).toEqual(['es', 'ink-mint', 'dark']);

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sueño' })));
  const dialog = screen.getByRole('dialog');
  expect(dialog.textContent).toContain('Sueño');
  await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' })));
  expect(screen.queryByRole('dialog')).toBeNull();

  expect(await repo.getOrigin()).toBe('user');
  expect(origin()).toBe('user');
  expect(screen.queryByRole('heading', { name: '¿Qué te gustaría entender?' })).toBeNull();
  expect(screen.getByRole('tablist')).toBeTruthy();
  const [made] = (await repo.getDefinitions()).metrics;
  const card = document.getElementById('card-' + made!.metric.id)!;
  expect(card.closest('[hidden]')).toBeNull();
  expect(card.textContent).toContain('Sueño');
  await vi.waitFor(() => expect(card.contains(document.activeElement)).toBe(true)); // the Log opens on it
  act(() => setLanguage('en'));
});
