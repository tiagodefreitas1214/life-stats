// @vitest-environment jsdom
// The welcome screen (step 5.13b), on the fake repository with nothing in it yet: the page opens on it, without the
// tabs; the language chosen there is saved and the page follows it; a template's chip opens the creator filled in on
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

  expect(await screen.findByRole('heading', { name: 'Welcome', level: 1 })).toBeTruthy();
  // The app's own buttons, not the browser's: the demo's and the import's are secondary buttons, the creator's primary.
  const welcome = within(document.querySelector<HTMLElement>('section.welcome')!);
  expect(welcome.getByRole('button', { name: 'Open the demo' }).className).toBe('textbtn');
  expect(welcome.getByText('Choose an export…').closest('label')!.className).toBe('textbtn filepick');
  expect(welcome.getByRole('button', { name: '+ Create your own' }).className).toBe('primary');
  expect(screen.queryByRole('tablist')).toBeNull();
  expect(screen.queryByRole('note')).toBeNull(); // not the demo
  for (const group of ['Body', 'Mind', 'Habits', 'Cut down'])
    expect(screen.getByRole('group', { name: group })).toBeTruthy();

  await act(async () => fireEvent.click(screen.getByRole('radio', { name: 'Español' })));
  expect(screen.getByRole('heading', { name: 'Bienvenida', level: 1 })).toBeTruthy();
  expect((await repo.getSettings()).language).toBe('es');

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sueño' })));
  const dialog = screen.getByRole('dialog');
  expect(dialog.textContent).toContain('Sueño');
  await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' })));
  expect(screen.queryByRole('dialog')).toBeNull();

  expect(await repo.getOrigin()).toBe('user');
  expect(origin()).toBe('user');
  expect(screen.queryByRole('heading', { name: 'Bienvenida' })).toBeNull();
  expect(screen.getByRole('tablist')).toBeTruthy();
  const [made] = (await repo.getDefinitions()).metrics;
  const card = document.getElementById('card-' + made!.metric.id)!;
  expect(card.closest('[hidden]')).toBeNull();
  expect(card.textContent).toContain('Sueño');
  await vi.waitFor(() => expect(card.contains(document.activeElement)).toBe(true)); // the Log opens on it
  act(() => setLanguage('en'));
});
