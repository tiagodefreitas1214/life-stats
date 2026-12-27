// @vitest-environment jsdom
// The menus of the Log (design.md, "Menus"): each says whose it is, and offers the same for every metric and for every
// category, whatever it holds; a metric made from a category's menu lands in it, a template's too; and a category's name
// and colour change from there.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { DEFS, putMetric, setDefinitions, setSkipped } from '../data';
import { t } from '../i18n';
import { LogView } from '../log/LogView';
import { flushSave, getDayState, loadDay, setDayUi } from '../log/session';
import { registerNav } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import { NoticeBar } from '../shell/NoticeBar';
import { fakeToday } from '../testing/clock';
import { TEST_DEFS } from '../testing/definitions';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { categoryId, metricId } from '../testing/local';
import { openRow, rowOf, type as typeIn } from '../testing/rows';
import { EditorHost } from './Creator';
import { closeEditor } from './open';

const DAY = '2026-12-08'; // a Tuesday
let repo: MemoryRepository;
const showView = vi.fn();
const unsaved = vi.fn();

beforeEach(async () => {
  fakeToday(DAY);
  repo = memoryRepository();
  seedStore({ log: await repo.getLog(), repository: repo });
  setDayUi({ unsaved });
  unsaved.mockClear();
  showView.mockClear();
  registerNav({ showView, saveHash: () => {} });
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has neither of these
  window.matchMedia = vi.fn(() => ({ matches: false }) as MediaQueryList);
  loadDay(DAY);
  render(
    <>
      <LogView />
      <NoticeBar />
      <EditorHost />
    </>,
  );
  return () => act(() => closeEditor());
});

/** A menu opened by its button, and what it says and offers. */
const open = (label: string) => fireEvent.click(screen.getByRole('button', { name: label }));
const title = () => document.querySelector('.menu-title')!;
const offers = () => [...document.querySelectorAll('.menu-items button')].map((b) => b.textContent);
const choose = (text: string) => act(async () => fireEvent.click(screen.getByRole('button', { name: text })));
const category = (key: string) => DEFS!.categories.find((c) => c.id === categoryId(key))!;

const WHOLE = ['Edit', 'History', 'See in Stats', t('log.skip'), 'Pause…', 'Archive', 'Delete…'];

test('every metric’s menu says whose it is and offers the same, however it is answered', () => {
  const names = TEST_DEFS.metrics.map((d) => d.metric.name).filter((name) => document.body.textContent.includes(name));
  expect(names.length).toBeGreaterThan(5);
  for (const name of names) {
    open('Options for ' + name);
    expect(title().querySelector('b')!.textContent).toBe(name);
    expect(title().querySelector('.ring')).not.toBeNull();
    expect(offers(), name).toEqual(WHOLE);
  }
});

test('Skip only while nothing is logged; then Ask again; Resume while it is paused', async () => {
  await repo.saveValues(DAY, { [metricId('sleep')]: { value: 7 } });
  await repo.skip(DAY, [metricId('gym')]);
  await repo.pause({ metric: metricId('happy') }, DAY, null);
  const [defs, log] = [await repo.getDefinitions(), await repo.getLog()];
  await act(async () => {
    seedStore({ log, repository: repo });
    setDefinitions(defs);
    setSkipped([{ day: DAY, metric: metricId('gym') }]);
    loadDay(DAY);
  });
  open('Options for Sleep');
  expect(offers()).toEqual(WHOLE.filter((x) => x !== t('log.skip')));
  open('Options for Gym');
  expect(offers()).toEqual(WHOLE.map((x) => (x === t('log.skip') ? 'Ask again' : x)));
  open('Options for Happiness');
  expect(offers()).toEqual(['Edit', 'History', 'See in Stats', 'Resume', 'Archive', 'Delete…']);
  expect(title().textContent).toContain('Paused');
});

test('an open row keeps its menu, by its “⋯”: a choice closes the row first, and says what wasn’t stored', async () => {
  openRow('Sleep');
  typeIn('Sleep', '6');
  const dots = within(rowOf('Sleep')).getByRole('button', { name: 'Options for Sleep' });
  expect(dots.closest('.dots')).not.toBeNull();
  open('Options for Sleep');
  expect(offers()).toEqual(WHOLE);
  await choose('Pause…');
  expect(unsaved).toHaveBeenCalledOnce();
  expect(getDayState().row).toBeNull();
  expect(screen.getByRole('dialog', { name: /Pause/ })).toBeTruthy();
  await act(() => flushSave());
  expect(await repo.getLog({ from: DAY })).toEqual([]);
  // The row is closed, so its name opens the menu again, and it has the focus once the dialog closes.
  act(() => closeEditor());
  expect(document.activeElement).toBe(rowOf('Sleep').querySelector('.namebtn'));
  expect(within(rowOf('Sleep')).queryByRole('textbox')).toBeNull();
});

test('a category’s menu says it is a category, and how many metrics it has; “Other” is never archived or deleted', async () => {
  open('Options for the category Mood');
  expect(title().textContent).toBe('MoodCategory · 4 metrics');
  expect(offers()).toEqual([
    'New metric here',
    'Change name and colour',
    'Put its metrics in order',
    'Pause its metrics…',
    'Archive with its metrics',
    'Delete…',
  ]);
  const gym = DEFS!.metrics.find((d) => d.metric.id === metricId('gym'))!;
  await act(async () => putMetric({ ...gym, metric: { ...gym.metric, category_id: null } }));
  open('Options for the category Other');
  expect(title().textContent).toBe('OtherCategory · 1 metric');
  expect(offers()).toEqual([
    'New metric here',
    'Change name and colour',
    'Put its metrics in order',
    'Pause its metrics…',
  ]);
});

test('folded, its line opens it and only its “⋯” opens the menu', () => {
  const section =
    document.getElementById('log-' + category('mood').key) ?? document.querySelector<HTMLElement>('.cat')!;
  fireEvent.click(within(section).getByRole('button', { expanded: true }));
  expect(section.classList.contains('is-folded')).toBe(true);
  expect(section.querySelector('.cathead .namebtn')).toBeNull();
  fireEvent.click(section.querySelector('.dots button')!);
  expect(offers()).toHaveLength(6);
  expect(section.classList.contains('is-folded')).toBe(true);
});

test.each(['a metric of your own', 'a template of another group'])(
  '“New metric here” makes %s in that category',
  async (kind) => {
    open('Options for the category Mood');
    await choose('New metric here');
    const dialog = within(screen.getByRole('dialog'));
    const name = dialog.getByRole('textbox', { name: t('editor.name.label') });
    fireEvent.change(name, { target: { value: kind.startsWith('a template') ? 'exercise' : 'Juggling' } });
    if (kind.startsWith('a template'))
      fireEvent.click(dialog.getByRole('button', { name: t('editor.name.chooseOne', { name: 'Exercise' }) }));
    else fireEvent.click(dialog.getByRole('button', { name: 'Create “Juggling”' }));
    if (kind.startsWith('a metric')) {
      fireEvent.click(dialog.getByRole('radio', { name: /^Yes/ }));
      const next = () => fireEvent.click(dialog.getByRole('button', { name: 'Next' }));
      next(); // the goal
      next(); // save
    }
    // It can still be changed before saving.
    const list = dialog.getByRole('combobox', { name: 'Category' }) as HTMLSelectElement;
    expect(list.selectedOptions[0]!.textContent).toBe('Mood');
    await act(async () => fireEvent.click(dialog.getByRole('button', { name: 'Save' })));
    const made = (await repo.getDefinitions()).metrics.at(-1)!;
    expect(made.metric).toMatchObject({
      name: kind.startsWith('a template') ? 'Exercise' : 'Juggling',
      category_id: categoryId('mood'),
    });
  },
);

test('“Change name and colour”: one sheet writes both, and an empty name says what is wrong', async () => {
  open('Options for the category Mood');
  await choose('Change name and colour');
  const sheet = within(screen.getByRole('dialog', { name: 'Change name and colour' }));
  const name = sheet.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
  expect(name.value).toBe('Mood');
  fireEvent.change(name, { target: { value: '  ' } });
  await act(async () => fireEvent.submit(name.closest('form')!));
  expect(name.getAttribute('aria-invalid')).toBe('true');
  expect(category('mood').name).toBe('Mood');
  fireEvent.change(name, { target: { value: 'How I feel' } });
  fireEvent.click(sheet.getByRole('radio', { name: 'Teal' }));
  await act(async () => fireEvent.submit(name.closest('form')!));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(category('mood')).toMatchObject({ name: 'How I feel', color: 'teal' });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Options for the category How I feel' }));
});
