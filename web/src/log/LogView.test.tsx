// @vitest-environment jsdom
// The Log tab as the user meets it, on the fake repository: the day and how to move to another, the streak, every way to
// answer a row (one tap, two words, or what opens in it, one row at a time; what it holds only stored by Done), Retry, deleting a day, the mark on a value logged another way, the categories' counts and
// folding, the lists' chips, pausing (step 5.11a), skipping a metric's day or the whole day (5.11b), and "Next: Gym"
// once the metric it comes after is answered (5.12).
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { glassPath } from '../components/glass';
import { activeGroups, loggedDay, putLists, putMetric, readingOn, setDefinitions, setSkipped } from '../data';
import { levelFill } from '../metrics/levels';
import { makeRows } from '../model/rows';
import { registerNav } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { dayIn, openCalendar, pickDay, typeDate } from '../testing/dates';
import {
  ANGER_FACES,
  defOf,
  logged,
  memoryRepository,
  seedStore,
  TEST_PROFILE,
  versionOf,
  wordlessLevels,
  type Seed,
} from '../testing/fixtures';
import { TEST_DEFS } from '../testing/definitions';
import { box, finish, lineOf, openRow, rowOf as card, says, type as typeIn } from '../testing/rows';
import { categoryId, levelId, metricId } from '../testing/local';
import { NOW } from '../testing/model';
import { addDays, listDays, longDate } from '../util';
import { EditorHost } from '../editor/EditorHost';
import { closeEditor } from '../editor/open';
import { toFill } from '../missing/days';
import { setFillOpen } from '../missing/panel';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { getPlace } from '../stats/place';
import { LogView } from './LogView';
import { flushSave, loadDay, setDayUi, type DayUi } from './session';

let repo: MemoryRepository;
const asked = vi.fn<DayUi['ask']>();
const showView = vi.fn();
const unsaved = vi.fn();

beforeEach(async () => {
  fakeToday('2026-12-08'); // a Tuesday
  repo = memoryRepository();
  await repo.saveValues('2026-12-07', {
    [metricId('sleep')]: { value: 7 },
    [metricId('coffee')]: { value: 3 },
    [metricId('anger')]: { level: levelId('anger', 'Low') },
    [metricId('gym')]: { value: 1 },
  });
  seedStore({ log: await repo.getLog(), repository: repo });
  asked.mockReset();
  showView.mockClear();
  asked.mockResolvedValue(true);
  setFillOpen(false);
  unsaved.mockClear();
  setDayUi({ ask: asked, unsaved });
  registerNav({ showView, saveHash: () => {} });
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
  loadDay('2026-12-08');
});

afterEach(async () => {
  await act(() => flushSave());
});

/** Let what was answered be written. */
const save = () => act(() => flushSave());
/** Do something whose effect comes after a few awaits (moving to a day, deleting it), and let it finish. */
const settle = (action: () => void) =>
  act(async () => {
    action();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const status = () => screen.getByRole('status').textContent;
/** The day's menu, opened: what it offers, or a press on one of them. */
const dayMenu = () => {
  const opener = screen.getByLabelText('Options for this day');
  if (opener.getAttribute('aria-expanded') === 'false') fireEvent.click(opener);
  return opener.parentElement!;
};
const dayOffers = () => {
  const offers = [...dayMenu().querySelectorAll('.menu-items button')].map((b) => b.textContent);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  return offers;
};
const inDayMenu = (name: string) => {
  const menu = dayMenu();
  return settle(() => fireEvent.click(within(menu).getByRole('button', { name })));
};
/** A category's card, and its count: "1 of 3", with nothing when nothing in it waits for an answer. */
const category = (key: string) => document.getElementById('log-' + categoryId(key))!;
const countOf = (key: string) => document.getElementById('count-' + categoryId(key))?.textContent;
/** A category's own menu, opened by its name. */
const inCategoryMenu = (key: string, name: string) => {
  fireEvent.click(category(key).querySelector('.cathead .namebtn')!);
  return within(category(key)).getByRole('button', { name });
};
/** A control of a row, opening it first. */
const inRow = (name: string, label: string | RegExp) => within(openRow(name)).getByRole('button', { name: label });
/** A metric's typed number on a day, as the store holds it after a save. */
const held = (day: string, key: string) => loggedDay(day)?.values[metricId(key)]?.value;
/** The words of a group's pressed buttons; a level's tile is known by its name alone, its hint beside it. */
const pressed = (group: HTMLElement) =>
  within(group)
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => b.querySelector('.tile-name')?.textContent ?? b.textContent);

test('the top of the Log: Today, Yesterday, the way back, and buttons that stop at today', async () => {
  render(<LogView />);
  expect(screen.getByRole('heading', { name: 'Today' })).toBeTruthy();
  expect(screen.getByText('Tuesday 8 December').getAttribute('title')).toBe(longDate('2026-12-08'));
  expect(screen.getByRole('button', { name: 'Next day' }).hasAttribute('disabled')).toBe(true);
  expect(screen.queryByRole('button', { name: 'Back to today' })).toBeNull();
  expect(status()).toBe('Not logged yet');
  expect(dayOffers()).toEqual(['Days to fill in, and skipped']);

  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(screen.getByRole('heading', { name: 'Yesterday' })).toBeTruthy();
  expect(screen.getByText('Monday 7 December')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next day' }).hasAttribute('disabled')).toBe(false);
  expect(status()).toBe('Saved on 8 Dec at 12:00');
  expect(dayOffers()).toEqual(['Days to fill in, and skipped', 'Delete this day']);
  fireEvent.click(screen.getByRole('button', { name: 'Pick a day' }));
  expect(within(openCalendar()).getByRole('gridcell', { selected: true }).textContent).toBe('7');
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Back to today' })));
  expect(screen.getByRole('heading', { name: 'Today' })).toBeTruthy();
});

test('a day picked from the calendar opens, and the calendar closes; no day to come can be picked', async () => {
  render(<LogView />);
  await pickDay('Pick a day', '2026-12-01');
  await settle(() => {});
  expect(screen.getByRole('heading', { name: '7 days ago' })).toBeTruthy();
  expect(openCalendar()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Pick a day' }));
  expect([dayIn('2026-12-08').disabled, dayIn('2026-12-09').disabled]).toEqual([false, true]);
});

test('the calendar has a dot on each day with something to fill in, and follows it as it is answered', async () => {
  render(<LogView />);
  fireEvent.click(screen.getByRole('button', { name: 'Pick a day' }));
  const dots = () => [...openCalendar().querySelectorAll('.has-dot')].map((d) => d.getAttribute('data-day'));
  const { some, runs } = toFill({ from: '2026-12-01', to: '2026-12-31' });
  const list = [...some.map((x) => x.day), ...runs.flatMap((r) => listDays(r.from, r.to))].sort();
  expect(list.length).toBeGreaterThan(0);
  expect(dots()).toEqual(list);
  const [first] = list as [string];
  expect(dayIn(first).getAttribute('aria-label')).toBe(longDate(first) + ', Something still to fill in');
  act(() => setSkipped([{ day: first, metric: null }]));
  expect(dots()).toEqual(list.filter((d) => d !== first));
});

test('a day of another year says which', async () => {
  fakeToday('2027-01-03');
  loadDay('2026-12-30');
  render(<LogView />);
  expect(document.getElementById('day-label')!.textContent).toBe(longDate('2026-12-30'));
});

test('the streak: today counts once something is logged on it, and a past day filled in never does', async () => {
  const ago = (n: number) => addDays('2026-12-08', -n);
  seedStore({ log: await repo.getLog(), sameDay: [ago(1), ago(2), ago(3), ago(6)], repository: repo });
  render(<LogView />);
  const streak = () => document.querySelector('.streak')!;
  const days = () => [...streak().querySelectorAll('[data-day]')].map((d) => d.getAttribute('data-day'));
  expect(streak().querySelector('h2')!.textContent).toBe('3 days in a row');
  expect(days()).toEqual(['logged', 'none', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead']);
  fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Not done' })); // a "no" pressed on purpose counts
  await save();
  expect(streak().querySelector('h2')!.textContent).toBe('4 days in a row');
  expect(days().slice(0, 2)).toEqual(['logged', 'logged']);

  // The 4th, four days ago, was never logged that same day: filling it in repairs nothing.
  await settle(() => loadDay(ago(4)));
  expect(document.querySelector('.streak')).toBeNull(); // it is today's
  fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Done' }));
  await save();
  await settle(() => loadDay('2026-12-08'));
  expect(streak().querySelector('h2')!.textContent).toBe('4 days in a row');
  // The only thing logged today, taken back: today counts no more, and yesterday's still do.
  fireEvent.click(inRow('Gym', 'Not done'));
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined();
  expect(streak().querySelector('h2')!.textContent).toBe('3 days in a row');
});

test('the streak never blames: how to start one, and after a day away the best one', () => {
  const words = (sameDay: string[]) => {
    seedStore({ sameDay });
    const { unmount } = render(<LogView />);
    const said = [...document.querySelectorAll('.streak h2, .streak .hint')].map((n) => n.textContent);
    unmount();
    return said;
  };
  expect(words([])).toEqual(['Log one thing to start', 'Days you logged something']);
  expect(words(['2026-12-08'])).toEqual(['1 day in a row', 'Days you logged something']);
  expect(words(['2026-12-03', '2026-12-04'])).toEqual(['Log one thing to start again', 'Your best: 2 days']);
  expect(words(['2026-12-03', '2026-12-04', '2026-12-08'])).toEqual([
    '1 day in a row',
    'Good to see you again. Your best: 2 days',
  ]);
  expect(words(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08'])).toEqual([
    '2 days in a row',
    'Days you logged something · Your best: 3 days',
  ]);
});

test('opening a row stores nothing, and never says that nothing was answered; one row is open at a time', async () => {
  render(<LogView />);
  const open = () => [...document.querySelectorAll('.metric.is-open .name')].map((n) => n.textContent);
  expect(open()).toEqual([]);
  // Before anything is touched: a button that says what it does, or the default in quiet text.
  expect(['Sleep', 'Coffee', 'Screen time', 'Happiness', 'Anger'].map(says)).toEqual([
    'Add',
    '0 cups',
    'Add',
    'Rate',
    'None',
  ]);
  for (const name of ['Sleep', 'Coffee', 'Happiness', 'Energy', 'Anger']) {
    openRow(name);
    expect(open()).toEqual([name]);
  }
  expect(document.getElementById('metrics')!.textContent).not.toMatch(/not (answered|rated|logged)|yet/i);
  // Done, its own button, its name and Esc close it, with the focus back on its button.
  const ways = [
    () => fireEvent.click(inRow('Sleep', 'Done: Sleep')),
    () => fireEvent.click(inRow('Sleep', 'Close: Sleep')),
    () => fireEvent.click(inRow('Sleep', 'Sleep')),
    () => fireEvent.keyDown(box('Sleep'), { key: 'Escape' }),
  ];
  for (const close of ways) {
    close();
    expect(open()).toEqual([]);
    expect(document.activeElement).toBe(card('Sleep').querySelector('.answer button'));
  }
  // Closed, its name opens its menu.
  expect(within(card('Sleep')).getByLabelText('Options for Sleep')).toBeTruthy();
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined();
  expect(await repo.getLog({ from: '2026-12-08' })).toEqual([]);
});

test('with a mouse what opens is ready to use; with a finger no keyboard comes up unasked', () => {
  const pointer = (fine: boolean) =>
    vi.stubGlobal(
      'matchMedia',
      vi.fn((q: string) => ({ matches: fine && q.includes('fine') })),
    );
  render(<LogView />);
  pointer(true);
  const typing = box('Sleep');
  expect(document.activeElement).toBe(typing);
  openRow('Happiness');
  expect(document.activeElement).toBe(within(card('Happiness')).getByRole('slider'));
  pointer(false);
  const sleep = box('Sleep');
  expect(document.activeElement).not.toBe(sleep);
  vi.unstubAllGlobals();
});

test('an optional yes/no is one circle: a tap says yes, another takes it back, and no "no" is ever stored', async () => {
  render(<LogView />);
  const reading = within(card('Reading')).getByRole('button', { name: 'Read today: Reading' });
  expect(within(card('Reading')).queryByRole('button', { name: 'Not done' })).toBeNull();
  expect(reading.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(reading);
  expect(reading.getAttribute('aria-pressed')).toBe('true');
  await save();
  expect(held('2026-12-08', 'read')).toBe(1);
  fireEvent.click(reading);
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined();
});

test('a required yes/no keeps two answers; answered, it shows its word, which opens both again', async () => {
  render(<LogView />);
  const words = () => within(card('Gym')).getByRole('group', { name: 'Gym' });
  const names = () =>
    within(words())
      .getAllByRole('button')
      .map((b) => b.textContent);
  expect(names()).toEqual(['Done', 'Not done']);
  expect(pressed(words())).toEqual([]);
  fireEvent.click(within(words()).getByRole('button', { name: 'Not done' }));
  expect(says('Gym')).toBe('Not done');
  expect(within(card('Gym')).queryByRole('group', { name: 'Gym' })).toBeNull();
  expect(status()).toBe('Saving…');
  await save();
  expect(status()).toBe('Saved for 8 Dec at 12:00');
  expect(held('2026-12-08', 'gym')).toBe(0);
  // Its word opens both, and pressing the chosen one takes it back.
  openRow('Gym');
  expect(names()).toEqual(['Done', 'Not done']);
  expect(pressed(words())).toEqual(['Not done']);
  fireEvent.click(within(words()).getByRole('button', { name: 'Not done' }));
  expect(pressed(words())).toEqual([]);
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined(); // taken back: nothing stored
});

test('"none at all" keeps two answers too, and so do two words of the user’s own, the default one in quiet text', () => {
  seedStore({
    define: (rows) => {
      Object.assign(versionOf(rows, 'read'), {
        yes_label: 'Office',
        no_label: 'Home',
        when_blank: 'default',
        empty_value: 0,
      });
      Object.assign(versionOf(rows, 'gym'), { required: 0, yes_label: 'Had one', no_label: null });
      const goal = rows.goals.find((g) => g.metric_id === metricId('gym'))!;
      Object.assign(goal, { direction: 'none', target: null, days_count: null, days_limit: null, ideal: null });
    },
    repository: repo,
  });
  render(<LogView />);
  const words = (name: string) => within(within(card(name)).getByRole('group', { name })).getAllByRole('button');
  expect(words('Gym').map((b) => b.textContent)).toEqual(['Had one', 'Not done']);
  expect(words('Reading').map((b) => [b.textContent, b.classList.contains('is-default')])).toEqual([
    ['Office', false],
    ['Home', true],
  ]);
  expect(words('Reading').map((b) => b.hasAttribute('data-user-text'))).toEqual([true, true]);
});

test('amounts: a default shows in quiet text, − and + step from it, typing is kept until the box is left', async () => {
  render(<LogView />);
  expect(card('Coffee').querySelector('.btn-row')!.classList.contains('is-default')).toBe(true);
  expect(box('Coffee').value).toBe('');
  expect(box('Coffee').placeholder).toBe('0');
  fireEvent.click(inRow('Coffee', 'Increase Coffee'));
  fireEvent.click(inRow('Coffee', 'Increase Coffee'));
  expect(box('Coffee').value).toBe('2');
  finish('Coffee');
  expect(says('Coffee')).toBe('2 cups');
  fireEvent.click(inRow('Sleep', 'Decrease Sleep'));
  expect(box('Sleep').value).toBe('0'); // blank counts as 0, and min holds

  fireEvent.focus(box('Sleep'));
  fireEvent.change(box('Sleep'), { target: { value: '7,5' } });
  expect(box('Sleep').value).toBe('7,5');
  fireEvent.blur(box('Sleep'));
  expect(box('Sleep').value).toBe('7.5');
  typeIn('Sleep', '30');
  expect(box('Sleep').value).toBe('24');
  typeIn('Sleep', '');
  expect(box('Sleep').value).toBe('');
  finish('Sleep');
  await save();
  expect(held('2026-12-08', 'coffee')).toBe(2);
  expect(Object.keys(loggedDay('2026-12-08')?.values ?? {})).toEqual([metricId('coffee')]); // a blank isn't stored
  // Enter is Done too, the answer on the row's button and the focus on it.
  typeIn('Sleep', '8');
  fireEvent.keyDown(box('Sleep'), { key: 'Enter' });
  expect(card('Sleep').classList.contains('is-open')).toBe(false);
  expect(says('Sleep')).toBe('8 h');
  expect(document.activeElement).toBe(card('Sleep').querySelector('.btn-row'));
  // And so is Ctrl+S, from anywhere in the row.
  typeIn('Sleep', '9');
  fireEvent.keyDown(inRow('Sleep', 'Increase Sleep'), { key: 's', ctrlKey: true });
  expect(says('Sleep')).toBe('9 h');
});

test('Done keeps what the day shows: a default, or the last value; nothing before that', async () => {
  seedStore({
    define: (rows) => void (versionOf(rows, 'screen').when_blank = 'last'),
    log: [logged('2026-12-05', { screen: 3.75 })],
    repository: repo,
  });
  render(<LogView />);
  // The last value in quiet text, with the day it is from.
  expect(says('Screen time')).toBe('3 h 45');
  expect(lineOf('Screen time')).toContain('from 5 Dec');
  expect(box('Screen time').value).toBe('');
  expect(box('Screen time').placeholder).toBe('3 h 45');
  expect(card('Screen time').textContent).toContain('Last logged on 5 Dec. Press Done if it is still right');
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined();
  fireEvent.click(inRow('Screen time', 'Done, keep 3 h 45: Screen time'));
  expect(card('Screen time').classList.contains('is-open')).toBe(false);
  // A level is kept by pressing it; its row's button only closes it.
  fireEvent.click(inRow('Anger', 'Close: Anger'));
  expect(says('Anger')).toBe('None');
  fireEvent.click(inRow('Anger', 'None'));
  await save();
  expect(held('2026-12-08', 'screen')).toBe(3.75);
  expect(loggedDay('2026-12-08')?.values[metricId('anger')]?.level_id).toBe(levelId('anger', 'None'));
  // Kept, it is this day's answer: no longer "from".
  expect(lineOf('Screen time')).not.toContain('from');
  // A row with nothing to keep only closes.
  fireEvent.click(inRow('Sleep', 'Done: Sleep'));
  expect(card('Sleep').classList.contains('is-open')).toBe(false);
  expect(loggedDay('2026-12-08')?.values[metricId('sleep')]).toBeUndefined();
});

test('times take 3h45, 3:45 or 45m in the same box as any amount', async () => {
  render(<LogView />);
  typeIn('Screen time', '3h45');
  expect(box('Screen time').value).toBe('3 h 45');
  typeIn('Screen time', '45m');
  expect(box('Screen time').value).toBe('45 min');
  typeIn('Screen time', '7:05');
  finish('Screen time');
  expect(says('Screen time')).toBe('7 h 05');
  await save();
  expect(held('2026-12-08', 'screen')).toBeCloseTo(7 + 5 / 60, 2);
});

test('quick values: the user’s own usual ones, a press each; none for a metric just begun', async () => {
  const nights = { '2026-12-02': 7, '2026-12-03': 7, '2026-12-04': 8, '2026-12-05': 6.5, '2026-12-06': 8 };
  seedStore({ log: Object.entries(nights).map(([day, sleep]) => logged(day, { sleep })), repository: repo });
  render(<LogView />);
  const quick = within(openRow('Sleep')).getByRole('group', { name: 'Your usual values' });
  const values = within(quick).getAllByRole('button');
  expect(values.map((b) => b.textContent)).toEqual(['6.5 h', '7 h', '8 h']);
  fireEvent.click(values[1]!);
  expect(box('Sleep').value).toBe('7');
  await save();
  expect(held('2026-12-08', 'sleep')).toBeUndefined();
  finish('Sleep');
  await save();
  expect(held('2026-12-08', 'sleep')).toBe(7);
  expect(within(openRow('Coffee')).queryByRole('group', { name: 'Your usual values' })).toBeNull();
});

test('a quick value shows which one is chosen, and the row stays open for a change of mind', () => {
  const nights = { '2026-12-02': 7, '2026-12-03': 7, '2026-12-04': 8, '2026-12-05': 6.5, '2026-12-06': 8 };
  seedStore({ log: Object.entries(nights).map(([day, sleep]) => logged(day, { sleep })), repository: repo });
  render(<LogView />);
  const quick = () => within(openRow('Sleep')).getByRole('group', { name: 'Your usual values' });
  expect(pressed(quick())).toEqual([]);
  fireEvent.click(within(quick()).getByRole('button', { name: '7 h' }));
  expect(pressed(quick())).toEqual(['7 h']);
  expect(card('Sleep').classList.contains('is-open')).toBe(true);
  fireEvent.click(inRow('Sleep', 'Increase Sleep'));
  expect(pressed(quick())).toEqual([]);
});

test('the top of a row is the same open as closed: its line stays under its name, and its question goes in the box', () => {
  putMetric({ ...defOf('sleep'), metric: { ...defOf('sleep').metric, hint: 'Hours in bed' } });
  render(<LogView />);
  const closed = lineOf('Sleep');
  const line = () => card('Sleep').querySelector('.line')!;
  const top = line().parentElement;
  openRow('Sleep');
  expect(line().parentElement).toBe(top);
  expect(line().closest('.metric-panel')).toBeNull();
  expect(card('Sleep').querySelectorAll('.line')).toHaveLength(1); // said once
  expect(card('Sleep').querySelector('.metric-panel .question')!.textContent).toBe('Hours in bed');
  expect(lineOf('Sleep')).toBe(closed);
  const bar = () => card('Sleep').querySelector<HTMLElement>('.goes-bar')!.style.getPropertyValue('--at');
  const before = bar();
  typeIn('Sleep', '10');
  expect(Number(bar())).toBeGreaterThan(Number(before));
  finish('Sleep');
  expect(line().parentElement).toBe(top);
});

test('a bar waits in the middle, and stores what it is moved to with Done; Clear, once something is stored', async () => {
  render(<LogView />);
  const slider = within(openRow('Happiness')).getByRole<HTMLInputElement>('slider', { name: 'Happiness' });
  const unset = () => slider.closest('.slide')!.classList.contains('is-untouched');
  const clear = () => within(openRow('Happiness')).queryByRole('button', { name: 'Clear: Happiness' });
  expect([slider.value, unset(), box('Happiness').value]).toEqual(['5', true, '']);
  fireEvent.click(slider); // tapping the waiting handle rates it there
  expect([slider.value, unset(), box('Happiness').value]).toEqual(['5', false, '5.00']); // its step's decimals
  fireEvent.change(slider, { target: { value: '7.25' } });
  expect(box('Happiness').value).toBe('7.25');
  fireEvent.click(inRow('Happiness', 'Increase Happiness'));
  expect(box('Happiness').value).toBe('7.50');
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined();
  expect(clear()).toBeNull(); // nothing stored, so nothing to clear
  finish('Happiness');
  await save();
  expect(held('2026-12-08', 'happy')).toBe(7.5);
  // Clear takes it back at once and closes the row, the focus on its button.
  fireEvent.click(clear()!);
  expect(says('Happiness')).toBe('Rate');
  expect(document.activeElement).toBe(card('Happiness').querySelector('.btn-row'));
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined();
});

test('a rating with up to 7 values: one button per value, in its own step; the one pressed closes the row', () => {
  const energy = defOf('energy');
  putMetric({ ...energy, versions: energy.versions.map((v) => ({ ...v, min: 0, max: 3, step: 0.5 })) });
  render(<LogView />);
  const buttons = () => within(within(openRow('Energy')).getByRole('group', { name: 'Energy' })).getAllByRole('button');
  expect(buttons().map((b) => b.textContent)).toEqual(['0', '0.5', '1', '1.5', '2', '2.5', '3']);
  fireEvent.click(buttons()[3]!);
  expect(card('Energy').classList.contains('is-open')).toBe(false);
  expect(says('Energy')).toBe('1.5');
  expect(document.activeElement).toBe(card('Energy').querySelector('.btn-row'));
  // The chosen one, pressed again, takes it back.
  expect(buttons()[3]!.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(buttons()[3]!);
  expect(says('Energy')).toBe('Rate');
});

test('a rating with more than 7 values (1 to 10 in whole steps) gets the bar, in its own step', () => {
  render(<LogView />);
  const slider = within(openRow('Energy')).getByRole<HTMLInputElement>('slider', { name: 'Energy' });
  expect([slider.min, slider.max, slider.step]).toEqual(['1', '10', '1']);
});

test('a level named only with an emoji is said, and found, with its description; each shows its own', () => {
  seedStore({ define: (rows) => wordlessLevels(rows, 'anger', ANGER_FACES) });
  render(<LogView />);
  const angry = inRow('Anger', '😠 A while');
  expect(angry.querySelector('.tile-name')!.textContent).toBe('😠');
  expect(angry.querySelector('.tile-hint')!.textContent).toBe('A while');
  fireEvent.click(angry);
  expect(says('Anger')).toBe('😠');
  expect(within(card('Anger')).getByRole('button', { name: '😠 A while, change it: Anger' })).toBeTruthy();
  // A name with words is said alone.
  act(() => seedStore());
  expect(screen.queryByRole('button', { name: 'Moderate A while' })).toBeNull();
});

test('levels: the lowest shows in quiet text on a new day; one press answers, the chosen one again takes it back', async () => {
  render(<LogView />);
  const anger = () => within(openRow('Anger')).getByRole('group', { name: 'Anger' });
  const level = (name: string) => within(anger()).getByRole('button', { name });
  expect(says('Anger')).toBe('None');
  expect(card('Anger').querySelector('.btn-row')!.classList.contains('is-default')).toBe(true);
  expect(pressed(anger())).toEqual([]);
  expect(level('None').classList.contains('is-default')).toBe(true);
  expect(level('High').textContent).toBe('HighMost of the day');
  // Each circle is fuller than the one before it, by the one calculation: empty for the first level, full for the last.
  const def = defOf('anger');
  const paths = def.levels.map((l) => glassPath(17, 17, 14, levelFill(def, '2026-12-08', l.score)));
  const drawn = [...anger().querySelectorAll('.tile')].map((b) => b.querySelector('path')?.getAttribute('d') ?? '');
  expect(drawn).toEqual(paths);
  expect([drawn[0], new Set(drawn).size]).toEqual(['', 4]);
  expect(anger().querySelector('[data-slip]')).toBeNull(); // no "none at all" here: the main colour
  fireEvent.click(level('Moderate'));
  expect(says('Anger')).toBe('Moderate');
  expect(pressed(anger())).toEqual(['Moderate']);
  fireEvent.click(level('Moderate'));
  expect(pressed(anger())).toEqual([]);
  fireEvent.click(level('None'));
  await save();
  expect(loggedDay('2026-12-08')?.values[metricId('anger')]?.level_id).toBe(levelId('anger', 'None'));
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(says('Anger')).toBe('Low');
  expect(card('Anger').classList.contains('is-open')).toBe(false); // a day opens with every row closed
});

test('levels with "none at all": every level above the lowest is a slip, wherever it stands on screen', () => {
  const anger = defOf('anger');
  const [none, low, ...rest] = anger.levels;
  putMetric({
    ...anger,
    goals: [makeRows(TEST_PROFILE, NOW).goal(metricId('anger'), '2026-11-01', { direction: 'none' })],
    levels: [{ ...low!, position: 0 }, { ...none!, position: 1 }, ...rest],
  });
  render(<LogView />);
  const signs = [...within(openRow('Anger')).getByRole('group', { name: 'Anger' }).querySelectorAll('.tile')].map(
    (b) => [b.querySelector('.tile-name')!.textContent, !!b.querySelector('path'), !!b.querySelector('[data-slip]')],
  );
  expect(signs.find(([name]) => name === 'None')).toEqual(['None', false, false]);
  expect(signs.filter(([name]) => name !== 'None').map((s) => s.slice(1))).toEqual([
    [true, true],
    [true, true],
    [true, true],
  ]);
});

test('the category counts, the rings and the lines follow an answer before it is written; an open row only its own line', () => {
  render(<LogView />);
  // Sleep, Gym and Screen time wait for an answer; Coffee starts at 0, so it never does.
  expect(countOf('body')).toBe('0 of 3');
  const ring = () => card('Gym').querySelector('.ring')!.getAttribute('data-state');
  expect([ring(), lineOf('Gym')]).toEqual(['going', '1 of 2 days, going well']);
  fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Done' }));
  expect(countOf('body')).toBe('1 of 3');
  expect([ring(), lineOf('Gym')]).toEqual(['met', '2 of 2 days, goal met · ideal 3 days']);
  fireEvent.click(inRow('Coffee', 'Increase Coffee'));
  finish('Coffee');
  expect(countOf('body')).toBe('1 of 3');
  for (const name of ['Sleep', 'Screen time']) {
    const before = [countOf('body'), lineOf(name)];
    fireEvent.click(inRow(name, 'Increase ' + name));
    expect(countOf('body')).toBe(before[0]); // shown, not stored: it counts only once it is
    expect(lineOf(name)).not.toBe(before[1]);
    finish(name);
  }
  expect(countOf('body')).toBe('3 of 3');
  expect(document.getElementById('count-' + categoryId('body'))!.classList.contains('is-done')).toBe(true);
});

const isFolded = (key: string) => category(key).classList.contains('is-folded');
const foldButton = (key: string) => category(key).querySelector<HTMLElement>('.catfold')!;

test('a category folds to one line once nothing in it is left to answer, its row closed and saved; a press opens it', async () => {
  render(<LogView />);
  fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Done' }));
  typeIn('Screen time', '1');
  finish('Screen time');
  typeIn('Sleep', '7');
  finish('Sleep');
  openRow('Sleep');
  await save();
  expect(countOf('body')).toBe('3 of 3');
  expect(isFolded('body')).toBe(false); // Sleep's row is open again: never under a finger
  fireEvent.click(inRow('Sleep', /^Done, .*: Sleep$/));
  await save();
  expect(isFolded('body')).toBe(true);
  expect(category('body').querySelectorAll('.metric')).toHaveLength(0);
  expect(foldButton('body').getAttribute('aria-label')).toBe('Body: 3 of 3 answered');
  expect(foldButton('body').getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(foldButton('body')); // the focus was in it

  fireEvent.click(foldButton('body'));
  expect(isFolded('body')).toBe(false);
  // Opened by hand it stays open, whatever is answered next; and Coffee, which starts at 0, never held it open.
  fireEvent.click(inRow('Coffee', 'Increase Coffee'));
  fireEvent.click(inRow('Coffee', /^Done, .*: Coffee$/));
  await save();
  expect(isFolded('body')).toBe(false);
});

test('folding by hand stores nothing, and a past day opens with every category open', async () => {
  const saved = vi.spyOn(repo, 'saveValues');
  await repo.saveValues('2026-12-07', { [metricId('screen')]: { value: 1 } });
  saved.mockClear();
  seedStore({ log: await repo.getLog(), repository: repo });
  render(<LogView />);
  fireEvent.click(foldButton('mood'));
  expect(isFolded('mood')).toBe(true);
  await save();
  expect(saved).not.toHaveBeenCalled();
  expect(loggedDay('2026-12-08')).toBeUndefined();
  // Body is complete on the 7th, a day opened to correct.
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(countOf('body')).toBe('3 of 3');
  expect([isFolded('body'), isFolded('mood')]).toEqual([false, false]);
});

test('a value logged when the metric was measured another way says so', () => {
  seedStore({
    define: (rows) => {
      rows.versions.push(
        makeRows(TEST_PROFILE, NOW).version(metricId('sleep'), '2026-12-01', { unit: 'min', min: 0, max: 1440 }),
      );
    },
    log: [logged('2026-11-20', { sleep: 7 }), logged('2026-12-07', { sleep: 7 })],
    repository: repo,
  });
  loadDay('2026-11-20');
  const { unmount } = render(<LogView />);
  expect(within(card('Sleep')).queryByText('Logged when it was measured another way')).toBeNull();
  unmount();
  loadDay('2026-12-07');
  render(<LogView />);
  expect(lineOf('Sleep')).toContain('Logged when it was measured another way');
  expect(says('Sleep')).toBe('7 h'); // the value in its own measure
  expect(within(openRow('Sleep')).getByText('min')).toBeTruthy(); // and typed with the version of its day
});

test('a save that fails says why, keeps the value, and Retry saves it', async () => {
  vi.spyOn(repo, 'saveValues').mockRejectedValueOnce(new Error("can't reach the tracker server"));
  render(<LogView />);
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(inRow('Coffee', 'Increase Coffee'));
  await settle(() => finish('Coffee'));
  const alert = screen.getByRole('alert');
  expect(alert.textContent).toBe("Not saved: can't reach the tracker server" + 'Retry');
  expect(screen.queryByRole('status')).toBeNull(); // said once
  expect(says('Coffee')).toBe('1 cups');
  await settle(() => fireEvent.click(within(alert).getByRole('button', { name: 'Retry' })));
  expect(status()).toBe('Saved for 8 Dec at 12:00');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(held('2026-12-08', 'coffee')).toBe(1);
});

test('a value the server refuses is not saved, with its reason', async () => {
  render(<LogView />);
  typeIn('Coffee', '2.5');
  await settle(() => finish('Coffee'));
  expect(screen.getByRole('alert').textContent).toBe('Not saved: Coffee must be a whole number' + 'Retry');
});

test('Delete this day asks first, then empties the day', async () => {
  render(<LogView />);
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(says('Sleep')).toBe('7 h');

  asked.mockResolvedValueOnce(false);
  await inDayMenu('Delete this day');
  expect(says('Sleep')).toBe('7 h');

  await inDayMenu('Delete this day');
  expect(asked).toHaveBeenLastCalledWith({
    title: 'Delete this day?',
    text: 'Everything logged on Monday, 7 December 2026 is deleted. You can’t undo it.',
    names: [],
    action: 'Delete',
  });
  expect(status()).toBe('Deleted');
  expect(says('Sleep')).toBe('Add');
  expect(says('Coffee')).toBe('0 cups');
  expect(dayOffers()).not.toContain('Delete this day');
  expect(await repo.getLog()).toEqual([]);
});

test('the days to fill in: one line above the rows, on every day; the day’s menu opens it even with none', async () => {
  render(<LogView />);
  const line = () => document.getElementById('fill-head');
  // Sleep and the gym are required, and nothing at all is logged from 1 November to 6 December.
  expect(line()!.textContent).toBe('36 days to fill in');
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(line()!.getAttribute('aria-expanded')).toBe('false');
  await inDayMenu('Days to fill in, and skipped');
  expect(line()!.getAttribute('aria-expanded')).toBe('true');
  expect(document.activeElement).toBe(line());
  fireEvent.click(line()!);

  await act(async () =>
    setSkipped(await repo.skipDays(Array.from({ length: 36 }, (_, i) => addDays('2026-11-01', i)))),
  );
  expect(line()).toBeNull();
  await inDayMenu('Days to fill in, and skipped');
  expect(line()!.textContent).toBe('Nothing left to fill in');
  fireEvent.click(line()!);
  expect(line()).toBeNull();
});

test('with no metric to log the day still opens, and says how to get one; nothing to pause or to skip', async () => {
  seedStore({ defs: { metrics: [] } });
  loadDay('2026-12-08');
  const { unmount } = render(<LogView />);
  expect(document.getElementById('day-label')?.textContent).toBe('Tuesday 8 December');
  expect(document.querySelectorAll('.metric')).toHaveLength(0);
  expect(document.querySelectorAll('section.cat')).toHaveLength(0);
  const nothing = () => within(document.getElementById('log-nothing')!);
  expect(nothing().getByText('There are no metrics to log.')).toBeTruthy();
  expect(
    nothing()
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['New metric']);
  expect(screen.getAllByRole('button', { name: 'New metric' })).toHaveLength(1);
  expect(screen.queryByRole('heading', { name: 'Log one thing to start' })).toBeNull();
  expect(screen.queryByRole('button', { name: /^(Pause everything|Skip this day)/ })).toBeNull();
  unmount();

  // Every one archived: the way to bring them back is in Settings, and the button goes there.
  seedStore({ define: (rows) => rows.metrics.forEach((m) => (m.state = 'archived')) });
  loadDay('2026-12-08');
  render(<LogView />);
  expect(nothing().getByText('Every metric is archived or deleted.')).toBeTruthy();
  await settle(() => fireEvent.click(nothing().getByRole('button', { name: 'See the archived ones' })));
  expect(showView.mock.lastCall?.[0]).toBe('settings');
});

test('the first days: with one or two metrics, one column in the middle, no count of goals, and nothing folds', async () => {
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // a laptop
  const few = {
    ...TEST_DEFS,
    start: '2026-12-08',
    metrics: TEST_DEFS.metrics.filter((m) => ['read', 'coffee'].includes(m.key)),
  };
  repo = memoryRepository(few);
  seedStore({ defs: few, repository: repo });
  loadDay('2026-12-08');
  render(<LogView />);
  const columns = () => document.querySelectorAll('.cats-column').length;
  expect(columns()).toBe(1);
  expect(document.querySelector('.logview')!.className).toContain('is-few');
  expect(screen.getByRole('heading', { name: 'Log one thing to start' })).toBeTruthy();
  expect(document.querySelector('.weekcard')).toBeNull();
  expect(document.querySelector('.fill')).toBeNull();
  // The first yes or no says how it works, also while it is being tapped for the first time.
  expect(card('Reading').textContent).toContain('Tap when you did it. A day you don’t tap counts as no.');
  fireEvent.click(card('Reading').querySelector('.tickbtn')!);
  await save();
  expect(card('Reading').textContent).toContain('A day you don’t tap counts as no.');
  expect(document.querySelectorAll('.cat.is-folded')).toHaveLength(0);
});

test('on a laptop the goals are counted by state once something is logged, not before', () => {
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList);
  seedStore();
  loadDay('2026-12-08');
  const { unmount } = render(<LogView />);
  expect(document.querySelectorAll('.cats-column')).toHaveLength(2);
  expect(document.querySelector('.weekcard')).toBeNull();
  unmount();
  seedStore({ log: [logged('2026-12-07', { sleep: 8 })] });
  loadDay('2026-12-08');
  render(<LogView />);
  expect(document.querySelector('.weekcard')).toBeTruthy();
});

test('each row’s menu opens its metric to be edited, the open day saved first', async () => {
  render(
    <>
      <LogView />
      <EditorHost />
    </>,
  );
  const card = document.getElementById('card-' + metricId('sleep'))!;
  fireEvent.click(within(card).getByLabelText('Options for Sleep'));
  await act(async () => fireEvent.click(within(card).getByRole('button', { name: 'Edit' })));
  expect(screen.getByRole('dialog', { name: 'Edit Sleep' })).toBeTruthy();
  expect(card.querySelector('.menu-items')).toBeNull();
  act(() => closeEditor());
});

test('a choice in a row’s menu leaves the focus on its name, where a dialog it opens gives it back on closing', async () => {
  render(<LogView />); // no dialog drawn: the focus as the menu leaves it
  const card = document.getElementById('card-' + metricId('sleep'))!;
  const menu = within(card).getByLabelText('Options for Sleep');
  for (const choice of ['Edit', 'History', 'Pause…', 'Delete…']) {
    fireEvent.click(menu);
    const button = within(card).getByRole('button', { name: choice });
    button.focus();
    await act(async () => fireEvent.click(button));
    expect(document.activeElement, choice).toBe(menu);
    expect(card.querySelector('.menu-items')).toBeNull();
  }
  act(() => closeEditor());
});

test('each row’s menu opens its metric’s History', async () => {
  render(
    <>
      <LogView />
      <EditorHost />
    </>,
  );
  const card = document.getElementById('card-' + metricId('sleep'))!;
  fireEvent.click(within(card).getByLabelText('Options for Sleep'));
  await act(async () => fireEvent.click(within(card).getByRole('button', { name: 'History' })));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('heading', { level: 2 }).textContent).toBe('History');
  expect(card.querySelector('.menu-items')).toBeNull();
  act(() => closeEditor());
});

test('Archive in a row’s menu happens at once, with Undo; Delete asks first when something is logged', async () => {
  render(
    <>
      <LogView />
      <NoticeBar />
      <EditorHost />
    </>,
  );
  const bar = () => document.querySelector('.noticebar') as HTMLElement;
  const choose = async (key: string, name: string, action: string) => {
    const card = document.getElementById('card-' + metricId(key))!;
    fireEvent.click(within(card).getByLabelText('Options for ' + name));
    await act(async () => fireEvent.click(within(card).getByRole('button', { name: action })));
  };

  await choose('coffee', 'Coffee', 'Archive');
  expect(asked).not.toHaveBeenCalled();
  expect(document.getElementById('card-' + metricId('coffee'))).toBeNull();
  expect(bar().textContent).toContain('Archived Coffee: no longer asked for on the Log');
  const undo = within(bar()).getByRole('button', { name: 'Undo: Coffee as it was' });
  expect(document.activeElement).toBe(undo); // the card that had the focus is gone
  expect((await repo.getDefinitions()).metrics.find((d) => d.metric.id === metricId('coffee'))?.metric.state).toBe(
    'archived',
  );
  await act(async () => fireEvent.click(undo));
  expect(document.getElementById('card-' + metricId('coffee'))).not.toBeNull();
  expect(bar().textContent).toContain('Coffee is back on the Log.');

  // Gym has a value: the question opens (DeleteDialog.test.tsx), and nothing is deleted yet.
  act(() => closeNotice());
  await choose('gym', 'Gym', 'Delete…');
  expect(screen.getByRole('dialog', { name: 'Delete Gym?' })).toBeTruthy();
  expect(document.getElementById('card-' + metricId('gym'))).not.toBeNull();
  expect((await repo.getDefinitions()).deleted).toEqual([]);
  act(() => closeEditor());
});

test('a day with values only of archived metrics has no "Delete this day"', async () => {
  await repo.saveValues('2026-12-08', { [metricId('coffee')]: { value: 2 } });
  seedStore({ log: await repo.getLog(), repository: repo });
  putMetric(await repo.setArchived(metricId('coffee'), true));
  loadDay('2026-12-08');
  render(<LogView />);
  expect(dayOffers()).toEqual(['Days to fill in, and skipped']);
});

/** The names of the cards the Log shows, category by category. */
const shownCards = () =>
  [...document.querySelectorAll('section.cat')].map((section) =>
    [...section.querySelectorAll('.metric .name')].map((n) => n.textContent),
  );
const chips = () => screen.queryByRole('group', { name: 'Which metrics to show' });

test('lists: no chips until there is one; a list shows its metrics in its order, the counts still count them all', async () => {
  render(<LogView />);
  expect(chips()).toBeNull();
  await repo.createList({ name: 'Morning', metrics: [metricId('happy'), metricId('coffee'), metricId('sleep')] });
  await act(async () => putLists((await repo.getDefinitions()).lists));
  expect(pressed(chips()!)).toEqual(['All']);
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Morning' })));
  expect(pressed(chips()!)).toEqual(['Morning']);
  expect(shownCards()).toEqual([['Coffee', 'Sleep'], ['Happiness']]);
  // Body's count is still of the 3 that wait, Gym (required) and Screen time included, though they are not shown.
  expect(countOf('body')).toBe('0 of 3');
  // Of the hidden ones only Gym is required: the optional ones with nothing logged are not counted.
  expect(screen.getByText(/hides \d+ still to answer/).closest('p')!.textContent).toBe(
    'Morning hides 1 still to answer' + 'Show all',
  );
  // Gym's days are still asked for: a list hides rows, never what is left to fill in.
  expect(document.getElementById('fill-head')).not.toBeNull();
  expect((await repo.getSettings()).logList).not.toBe('all');

  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Show all' })));
  expect(pressed(chips()!)).toEqual(['All']);
  expect(shownCards()).toEqual([
    ['Sleep', 'Gym', 'Coffee', 'Screen time'],
    ['Happiness', 'Energy', 'Anger', 'Reading'],
  ]);
  expect(screen.queryByText(/still to answer/)).toBeNull();
  expect((await repo.getSettings()).logList).toBe('all');
});

test('a list deleted while open: the Log shows every metric again, and the chips go with the last list', async () => {
  const morning = await repo.createList({ name: 'Morning', metrics: [metricId('sleep')] });
  putLists((await repo.getDefinitions()).lists);
  render(<LogView />);
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Morning' })));
  expect(shownCards()).toEqual([['Sleep']]);
  await repo.setListDeleted(morning.list.id, true);
  await act(async () => putLists((await repo.getDefinitions()).lists));
  expect(chips()).toBeNull();
  expect(shownCards()[0]).toEqual(['Sleep', 'Gym', 'Coffee', 'Screen time']);
});

test('with a list open, "Delete the whole day" says how many values are not on screen, and deletes them too', async () => {
  await repo.createList({ name: 'Morning', metrics: [metricId('sleep')] });
  putLists((await repo.getDefinitions()).lists);
  render(<LogView />);
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Morning' })));
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  await inDayMenu('Delete the whole day');
  // Coffee, Anger and Gym have values on the 7th, outside Morning.
  expect(asked).toHaveBeenLastCalledWith(
    expect.objectContaining({
      text: 'Everything logged on Monday, 7 December 2026 is deleted, in every metric. 3 values are not on screen: Morning doesn’t show them. You can’t undo it.',
      names: ['Morning'],
    }),
  );
  expect(await repo.getLog()).toEqual([]);
});

test('important metrics come first in their category, in the order given, marked "Important"; a list keeps it so', async () => {
  const important: Seed['define'] = (rows) => {
    for (const name of ['Coffee', 'Screen time']) rows.metrics.find((m) => m.name === name)!.priority = 'high';
  };
  repo = memoryRepository(TEST_DEFS, [], important);
  seedStore({ repository: repo, define: important });
  loadDay('2026-12-08');
  render(<LogView />);
  expect(shownCards()).toEqual([
    ['Coffee', 'Screen time', 'Sleep', 'Gym'],
    ['Happiness', 'Energy', 'Anger', 'Reading'],
  ]);
  // The mark is a word, so a screen reader says it; the star beside it is hidden from it.
  const mark = card('Coffee').querySelector('.importantmark')!;
  expect(mark.textContent).toBe('Important');
  expect(mark.querySelector('[data-icon="pin"]')!.getAttribute('aria-hidden')).toBe('true');
  expect(mark.closest('[data-user-text]')).toBeNull();
  expect(card('Sleep').querySelector('.importantmark')).toBeNull();
  // A list in its own order: the important ones still first, each part in the list's order.
  await repo.createList({
    name: 'Evening',
    metrics: [metricId('sleep'), metricId('screen'), metricId('happy'), metricId('coffee')],
  });
  await act(async () => putLists((await repo.getDefinitions()).lists));
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Evening' })));
  expect(shownCards()).toEqual([['Screen time', 'Coffee', 'Sleep'], ['Happiness']]);
});

test('the line counts only the required metrics a list hides: none hidden, no line; answered, it goes', async () => {
  render(<LogView />);
  // Sleep is required and in the list; Gym, the other required one, is hidden.
  await repo.createList({ name: 'Evening', metrics: [metricId('sleep'), metricId('happy')] });
  await repo.createList({ name: 'Body', metrics: [metricId('sleep'), metricId('gym')] });
  await act(async () => putLists((await repo.getDefinitions()).lists));
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Body' })));
  // Only optional metrics are hidden, with nothing logged: no line.
  expect(shownCards()).toEqual([['Sleep', 'Gym']]);
  expect(screen.queryByText(/still to answer/)).toBeNull();
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Evening' })));
  expect(screen.getByText(/still to answer/).closest('p')!.textContent).toBe(
    'Evening hides 1 still to answer' + 'Show all',
  );
  // Gym answered (from the All view), the line goes.
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'All' })));
  await settle(() => fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Done' })));
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Evening' })));
  expect(screen.queryByText(/still to answer/)).toBeNull();
});

test('Pause… from a row’s menu: its questions, then the card greyed with "Paused until", Resume, and Undo', async () => {
  render(
    <>
      <LogView />
      <NoticeBar />
      <EditorHost />
    </>,
  );
  const bar = () => document.querySelector('.noticebar') as HTMLElement;
  const sleep = () => document.getElementById('card-' + metricId('sleep'))!;
  const pausesOf = async () =>
    (await repo.getDefinitions()).metrics
      .find((d) => d.metric.id === metricId('sleep'))!
      .pauses.filter((p) => p.deleted_at === null)
      .map((p) => [p.from_day, p.to_day]);
  fireEvent.click(within(sleep()).getByLabelText('Options for Sleep'));
  fireEvent.click(within(sleep()).getByRole('button', { name: 'Pause…' }));
  const dialog = screen.getByRole('dialog', { name: 'Pause Sleep' });
  expect(within(dialog).getByLabelText('From')).toHaveProperty('value', '8 Dec 2026');
  const until = within(dialog).getByRole('textbox', { name: 'Until' });
  typeDate(until, '7/12/2026');
  expect(within(dialog).getByRole('button', { name: 'Pause' })).toHaveProperty('disabled', true);
  expect(dialog.textContent).toContain('The first day you can choose is 8 Dec 2026.');
  // A day to come: with no year it is the next one.
  typeDate(until, '3/1');
  expect(until).toHaveProperty('value', '3 Jan 2027');
  typeDate(until, '10 dec');
  await settle(() => fireEvent.click(within(dialog).getByRole('button', { name: 'Pause' })));

  expect(screen.queryByRole('dialog')).toBeNull();
  expect(sleep().classList.contains('is-paused')).toBe(true);
  expect(sleep().textContent).toContain('Paused until 10 Dec');
  expect(bar().textContent).toContain('Sleep is paused until 10 Dec.');
  expect(await pausesOf()).toEqual([['2026-12-08', '2026-12-10']]);
  // The card can still be answered.
  typeIn('Sleep', '6');
  finish('Sleep');
  await save();
  expect(held('2026-12-08', 'sleep')).toBe(6);

  // Undo takes it back; paused again, Resume ends it at once (begun today, it goes whole).
  await act(async () => fireEvent.click(within(bar()).getByRole('button', { name: 'Undo the pause' })));
  expect(sleep().classList.contains('is-paused')).toBe(false);
  expect(await pausesOf()).toEqual([]);
  await repo.pause({ metric: metricId('sleep') }, '2026-12-08', null);
  await act(async () => setDefinitions(await repo.getDefinitions()));
  expect(sleep().textContent).toContain('Paused');
  await act(async () => fireEvent.click(within(sleep()).getByRole('button', { name: 'Resume Sleep' })));
  expect(sleep().classList.contains('is-paused')).toBe(false);
  expect(bar().textContent).toContain('Sleep is resumed: from today it is asked for again.');
  expect(await pausesOf()).toEqual([]);
});

test('the day after a pause’s last day is not greyed, and is asked for', async () => {
  fakeToday('2026-12-07');
  await repo.pause({ metric: metricId('sleep') }, '2026-12-01', '2026-12-07');
  setDefinitions(await repo.getDefinitions());
  loadDay('2026-12-07');
  const { unmount } = render(<LogView />);
  const sleep = () => document.getElementById('card-' + metricId('sleep'))!;
  expect(sleep().classList.contains('is-paused')).toBe(true);
  // Paused until today: Resume is offered, and the day's count leaves it out until answered.
  expect(within(sleep()).getByRole('button', { name: 'Resume Sleep' })).toBeTruthy();
  unmount();

  fakeToday('2026-12-08');
  setDefinitions(await repo.getDefinitions());
  loadDay('2026-12-08');
  render(<LogView />);
  expect(sleep().classList.contains('is-paused')).toBe(false);
  expect(within(sleep()).queryByRole('button', { name: 'Resume Sleep' })).toBeNull();
  expect(readingOn(defOf('sleep'), '2026-12-08').kind).toBe('unanswered');
});

test('a category’s Pause… pauses its metrics in use; once all are paused today it offers Resume; Pause everything too', async () => {
  render(
    <>
      <LogView />
      <NoticeBar />
      <EditorHost />
    </>,
  );
  const bar = () => document.querySelector('.noticebar') as HTMLElement;
  fireEvent.click(inCategoryMenu('mood', 'Pause its metrics…'));
  const dialog = screen.getByRole('dialog', { name: 'Pause the category Mood' });
  expect(dialog.textContent).toContain('This pauses 4 metrics in use.');
  await settle(() => fireEvent.click(within(dialog).getByRole('button', { name: 'Pause' })));
  expect(bar().textContent).toContain('4 metrics of Mood are paused until 14 Dec.'); // a week, today inside it
  expect(inCategoryMenu('mood', 'Resume')).toBeTruthy();
  expect(document.querySelectorAll('.metric.is-paused')).toHaveLength(4);

  fireEvent.click(screen.getByRole('button', { name: 'Pause everything…' }));
  const everything = within(screen.getByRole('dialog', { name: 'Pause everything' }));
  fireEvent.click(everything.getByRole('button', { name: 'Until I resume' }));
  await settle(() => fireEvent.click(everything.getByRole('button', { name: 'Pause' })));
  expect(bar().textContent).toContain(
    '4 metrics are paused until resumed. 4 were already paused on some of those days',
  );
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Resume everything' })));
  expect(bar().textContent).toContain('8 metrics are resumed from today.');
  expect(document.querySelectorAll('.metric.is-paused')).toHaveLength(0);
});

test('Skip from a row’s menu: "Skipped" with Ask again, said apart from No or 0, with Undo in the message', async () => {
  render(
    <>
      <LogView />
      <NoticeBar />
    </>,
  );
  const bar = () => document.querySelector('.noticebar') as HTMLElement;
  const gym = () => card('Gym');
  expect(countOf('body')).toBe('0 of 3');
  fireEvent.click(within(gym()).getByLabelText('Options for Gym'));
  const skip = within(gym()).getByRole('button', { name: 'Skip: not due, or couldn’t' });
  // Its words tell it from No: "No or 0 means you didn't do it".
  expect(skip.getAttribute('title')).toMatch(/^No or 0 means you didn’t do it\. Skip means it wasn’t due/);
  await settle(() => fireEvent.click(skip));
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-08', metric: metricId('gym') }]);
  expect(gym().textContent).toContain('Skipped: it wasn’t due, or you couldn’t');
  expect(bar().textContent).toContain('Gym is skipped on ' + longDate('2026-12-08') + '.');
  // Skipped, a metric no longer waits for an answer.
  expect(countOf('body')).toBe('0 of 2');

  await settle(() => fireEvent.click(within(bar()).getByRole('button', { name: 'Undo the skip' })));
  expect(await repo.listSkipped()).toEqual([]);
  expect(gym().textContent).not.toContain('Skipped');
  // Skipped again, its own line asks for it again.
  await act(async () => setSkipped(await repo.skip('2026-12-08', [metricId('gym')])));
  await settle(() => fireEvent.click(within(gym()).getByRole('button', { name: 'Ask for Gym again' })));
  expect(await repo.listSkipped()).toEqual([]);
  expect(bar().textContent).toContain('Gym is asked for again on ' + longDate('2026-12-08') + '.');
});

test('a card with a value logged has no Skip: a logged value wins over a skip', async () => {
  loadDay('2026-12-07');
  render(<LogView />);
  fireEvent.click(within(card('Sleep')).getByLabelText('Options for Sleep'));
  expect(within(card('Sleep')).queryByRole('button', { name: /^Skip/ })).toBeNull();
  fireEvent.click(within(card('Happiness')).getByLabelText('Options for Happiness'));
  expect(within(card('Happiness')).getByRole('button', { name: /^Skip/ })).toBeTruthy();
});

test('Skip this day: one mark for the day, every card with nothing logged reads skipped, a logged one stays', async () => {
  loadDay('2026-12-07');
  render(
    <>
      <LogView />
      <NoticeBar />
    </>,
  );
  const bar = () => document.querySelector('.noticebar') as HTMLElement;
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Skip this day' })));
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-07', metric: null }]);
  expect(bar().textContent).toContain(longDate('2026-12-07') + ' is skipped whole');
  // Happiness had nothing logged: skipped with the day, taken back only with the day.
  expect(card('Happiness').textContent).toContain('Skipped with the whole day');
  expect(within(card('Happiness')).queryByRole('button', { name: 'Ask for Happiness again' })).toBeNull();
  expect(card('Sleep').textContent).not.toContain('Skipped');
  expect(says('Sleep')).toBe('7 h');
  expect(readingOn(defOf('sleep'), '2026-12-07')).toMatchObject({ kind: 'logged', value: 7 });
  expect(readingOn(defOf('happy'), '2026-12-07').kind).toBe('skipped');

  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Ask for this day again' })));
  expect(await repo.listSkipped()).toEqual([]);
  expect(card('Happiness').textContent).not.toContain('Skipped');
  // The message's Undo skips it again.
  await settle(() => fireEvent.click(within(bar()).getByRole('button', { name: 'Skip it again' })));
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-07', metric: null }]);
});

test('the day skipped whole: every category folds with no count, not "0 of 0"; one answered on it counts alone', async () => {
  render(<LogView />);
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Skip this day' })));
  expect([isFolded('body'), isFolded('mood')]).toEqual([true, true]);
  expect(document.querySelector('.catcount')).toBeNull();
  expect(foldButton('body').getAttribute('aria-label')).toBe('Body');
  expect(foldButton('body').hasAttribute('data-user-text')).toBe(true); // the user's own word, whatever the language
  fireEvent.click(foldButton('body'));
  // A card answered on the skipped day counts again, alone.
  typeIn('Sleep', '7');
  finish('Sleep');
  expect(countOf('body')).toBe('1 of 1');
  expect(foldButton('body').hasAttribute('data-user-text')).toBe(false); // the page's words around it
});

test('with a list open, "Skip the whole day" says it is the whole day, and skips every metric', async () => {
  await repo.createList({ name: 'Morning', metrics: [metricId('sleep')] });
  putLists((await repo.getDefinitions()).lists);
  render(<LogView />);
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Morning' })));
  expect(screen.queryByRole('button', { name: 'Skip this day' })).toBeNull();
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Skip the whole day' })));
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-08', metric: null }]);
  expect(readingOn(defOf('happy'), '2026-12-08').kind).toBe('skipped');
});

test('each question looks as its maker chose: an amount on a bar, a rating as a number (ADR 0021)', async () => {
  const chosen: Seed['define'] = (rows) => {
    for (const v of rows.versions) {
      if (v.metric_id === metricId('sleep')) v.log_control = 'bar';
      if (v.metric_id === metricId('happy')) v.log_control = 'number';
    }
  };
  repo = memoryRepository(TEST_DEFS, [], chosen);
  seedStore({ repository: repo, define: chosen });
  loadDay('2026-12-08');
  render(<LogView />);
  const sleep = card('Sleep');
  const bar = within(openRow('Sleep')).getByRole<HTMLInputElement>('slider', { name: 'Sleep' });
  expect([bar.min, bar.max, bar.step]).toEqual(['0', '24', '0.5']);
  expect([...sleep.querySelectorAll('.slide-end')].map((e) => e.textContent)).toEqual(['0 h', '24 h']);
  fireEvent.change(bar, { target: { value: '7.5' } });
  finish('Sleep');
  // Happiness goes from 0 to 10 in 0.25s: a number typed between two steps lands on the nearest, which can be saved.
  typeIn('Happiness', '7.3');
  finish('Happiness');
  await save();
  expect([held('2026-12-08', 'sleep'), held('2026-12-08', 'happy')]).toEqual([7.5, 7.25]);
});

/** Gym comes after Sleep (step 5.12). */
const chained: Seed['define'] = (rows) => {
  rows.chains.push(makeRows(TEST_PROFILE, NOW).chain(metricId('gym'), metricId('sleep')));
};
/** Press a button whose effect waits a frame (the focus moving), and let it land. */
const pressAndWait = (target: HTMLElement) =>
  act(async () => {
    fireEvent.click(target);
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });

test('Next: once Sleep is answered, its card offers Gym, which comes after it; pressing it focuses Gym’s control', async () => {
  repo = memoryRepository(TEST_DEFS, [], chained);
  seedStore({ repository: repo, define: chained });
  loadDay('2026-12-08');
  render(<LogView />);
  const next = () => within(card('Sleep')).queryByRole('button', { name: 'Next: Gym' });
  // Nothing before Sleep is answered, a number only typed included, and nothing moves by itself.
  expect(next()).toBeNull();
  typeIn('Sleep', '7');
  expect(next()).toBeNull();
  finish('Sleep');
  expect(next()).not.toBeNull();
  expect(next()!.querySelector('[data-user-text]')!.textContent).toBe('Gym');
  await pressAndWait(next()!);
  expect(card('Gym').querySelector('.answer')!.contains(document.activeElement)).toBe(true);
  // Gym answered: the line goes.
  await settle(() => fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Done' })));
  expect(next()).toBeNull();
});

test('Next is not offered for Gym skipped, paused or archived; a list that hides Gym gives way to All', async () => {
  repo = memoryRepository(TEST_DEFS, [], chained);
  seedStore({ repository: repo, define: chained });
  await repo.createList({ name: 'Morning', metrics: [metricId('sleep')] });
  putLists((await repo.getDefinitions()).lists);
  loadDay('2026-12-08');
  render(<LogView />);
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Morning' })));
  typeIn('Sleep', '7');
  finish('Sleep');
  const next = () => within(card('Sleep')).queryByRole('button', { name: 'Next: Gym' });
  expect(screen.queryByText('Gym', { selector: '.name' })).toBeNull();
  await pressAndWait(next()!);
  expect(within(chips()!).getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');
  expect(card('Gym').querySelector('.answer')!.contains(document.activeElement)).toBe(true);

  await act(async () => setSkipped(await repo.skip('2026-12-08', [metricId('gym')])));
  expect(next()).toBeNull();
  await act(async () => setSkipped(await repo.unskip('2026-12-08', metricId('gym'))));
  expect(next()).not.toBeNull();
  await act(async () => {
    await repo.pause({ metric: metricId('gym') }, '2026-12-08', null);
    setDefinitions(await repo.getDefinitions());
  });
  expect(next()).toBeNull();
  await act(async () => {
    await repo.resume({ metric: metricId('gym') });
    putMetric(await repo.setArchived(metricId('gym'), true));
  });
  expect(next()).toBeNull();
});

const ring = (name: string) => screen.getByRole('button', { name: `See ${name} in Stats` });

test('a ring, or the small drawing of a metric without a goal, opens its metric in Stats and logs nothing', async () => {
  const saved = vi.spyOn(repo, 'saveValues');
  render(<LogView />);
  for (const def of activeGroups().flatMap((g) => g.metrics)) {
    const { id, name } = def.metric;
    showView.mockClear();
    await settle(() => fireEvent.click(ring(name)));
    expect(getPlace()).toMatchObject({ metric: id, compare: '' });
    expect(showView.mock.calls).toEqual([['stats', { from: { day: '2026-12-08', y: 0, metric: id } }]]);
  }
  expect(saved).not.toHaveBeenCalled();
});

test('what is only typed isn’t stored by opening Stats; pressing the ring twice is one step', async () => {
  render(<LogView />);
  typeIn('Sleep', '6.5');
  await settle(() => {
    fireEvent.click(ring('Sleep'));
    fireEvent.click(ring('Sleep'));
  });
  expect(held('2026-12-08', 'sleep')).toBeUndefined();
  expect(unsaved).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ said: '6.5 h' }));
  expect(showView).toHaveBeenCalledTimes(1);
});

test('when an answer can’t be saved the Log stays open and says so, with Retry', async () => {
  // Neither as it is kept nor when Stats is opened, which tries again.
  const full = new Error('the disk is full');
  vi.spyOn(repo, 'saveValues').mockRejectedValueOnce(full).mockRejectedValueOnce(full);
  render(<LogView />);
  typeIn('Sleep', '6.5');
  await settle(() => finish('Sleep'));
  await settle(() => fireEvent.click(ring('Sleep')));
  expect(showView).not.toHaveBeenCalled();
  expect(says('Sleep')).toBe('6.5 h');
  const alert = screen.getByRole('alert');
  expect(alert.textContent).toContain('Not saved: the disk is full');
  await settle(() => fireEvent.click(within(alert).getByRole('button', { name: 'Retry' })));
  expect(held('2026-12-08', 'sleep')).toBe(6.5);
  await settle(() => fireEvent.click(ring('Sleep')));
  expect(showView).toHaveBeenCalledTimes(1);
});
