// @vitest-environment jsdom
// The Log tab as the user meets it, on the fake repository: the day bar, every kind of control (a default only a hint
// until pressed), saving only what was touched, Retry, deleting a day, the mark on a value logged another way, the
// missing-data reminder, the lists' chips, pausing (step 5.11a), skipping a card's day or the whole day (5.11b), and
// "Next: Gym" once the metric it comes after is answered (5.12).
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { loggedDay, putLists, putMetric, readingOn, setDefinitions, setSkipped } from '../data';
import { makeRows } from '../model/rows';
import { registerNav } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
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
import { levelId, metricId } from '../testing/local';
import { NOW } from '../testing/model';
import { longDate } from '../util';
import { EditorHost } from '../editor/Creator';
import { closeEditor } from '../editor/open';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { LogView } from './LogView';
import { flushSave, loadDay, setDayUi } from './session';

let repo: MemoryRepository;
const confirm = vi.fn<(question: string) => boolean>(() => true);
const showView = vi.fn();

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
  confirm.mockClear();
  confirm.mockReturnValue(true);
  setDayUi({ confirm, present: (apply) => apply() });
  registerNav({ showView, saveHash: () => {} });
  loadDay('2026-12-08');
});

afterEach(async () => {
  await act(() => flushSave());
});

/** Save now instead of waiting for the autosave. */
const save = () => act(() => flushSave());
/** Do something whose effect comes after a few awaits (moving to a day, deleting it), and let it finish. */
const settle = (action: () => void) =>
  act(async () => {
    action();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const status = () => screen.getByRole('status').textContent;
const card = (name: string) => screen.getByText(name, { selector: '.name' }).closest('.metric') as HTMLElement;
const box = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
/** A button by its words, also while it is hidden (a hidden button has no accessible name to find it by). */
const button = (text: string) => screen.getByText(text, { selector: 'button' });
/** A metric's typed number on a day, as the store holds it after a save. */
const held = (day: string, key: string) => loggedDay(day)?.values[metricId(key)]?.value;
/** The words of a group's pressed buttons. */
const pressed = (group: HTMLElement) =>
  within(group)
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => b.textContent);

test('the day bar: Today, Yesterday, and buttons that stop at today', async () => {
  render(<LogView />);
  expect(screen.getByText('Today', { selector: '.eyebrow' })).toBeTruthy();
  expect(screen.getByText(longDate('2026-12-08'))).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next day' }).hasAttribute('disabled')).toBe(true);
  expect(screen.getByRole('button', { name: 'Today' }).hasAttribute('disabled')).toBe(true);
  expect(status()).toBe('Not logged yet');
  expect(button('Delete this day').hidden).toBe(true);

  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(screen.getByText('Yesterday', { selector: '.eyebrow' })).toBeTruthy();
  expect(screen.getByText(longDate('2026-12-07'))).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next day' }).hasAttribute('disabled')).toBe(false);
  expect(status()).toBe('Saved on 8 Dec at 12:00');
  expect(button('Delete this day').hidden).toBe(false);
  expect((screen.getByLabelText('Pick a day') as HTMLInputElement).value).toBe('2026-12-07');
});

test('picking a date opens it', async () => {
  render(<LogView />);
  const picker = screen.getByLabelText('Pick a day') as HTMLInputElement;
  picker.value = '2026-12-01';
  await settle(() => picker.dispatchEvent(new Event('change')));
  expect(screen.getByText('7 days ago', { selector: '.eyebrow' })).toBeTruthy();
});

test('a yes/no has neither answer pressed on a new day; pressing one stores it, pressing it again takes it back', async () => {
  render(<LogView />);
  const gym = within(card('Gym')).getByRole('group', { name: 'Gym' });
  expect(
    within(gym)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['Done', 'Not done']);
  expect(pressed(gym)).toEqual([]);
  fireEvent.click(within(gym).getByRole('button', { name: 'Done' }));
  expect(pressed(gym)).toEqual(['Done']);
  expect(status()).toBe('Saving…');
  await save();
  expect(status()).toBe('Saved for 8 Dec at 12:00');
  expect(held('2026-12-08', 'gym')).toBe(1);
  fireEvent.click(within(gym).getByRole('button', { name: 'Done' }));
  expect(pressed(gym)).toEqual([]);
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined(); // taken back: nothing stored
  // The metric's own words where it has them.
  const reading = within(card('Reading')).getByRole('group', { name: 'Reading' });
  expect(
    within(reading)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['Read today', 'Not done']);
});

test('a yes/no’s default is a hint until pressed; pressing it stores it, pressing it again takes it back', async () => {
  seedStore({
    define: (rows) => Object.assign(versionOf(rows, 'read'), { when_blank: 'default', empty_value: 0 }),
    repository: repo,
  });
  render(<LogView />);
  const reading = within(card('Reading')).getByRole('group', { name: 'Reading' });
  const no = within(reading).getByRole('button', { name: 'Not done' });
  expect(pressed(reading)).toEqual([]);
  expect(no.classList.contains('suggested')).toBe(true);
  expect(no.title).toBe('What a day with nothing logged shows: press it to log it');
  fireEvent.click(no);
  expect(pressed(reading)).toEqual(['Not done']);
  expect(no.classList.contains('suggested')).toBe(false);
  await save();
  expect(held('2026-12-08', 'read')).toBe(0);
  fireEvent.click(no);
  expect(pressed(reading)).toEqual([]);
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined();
});

test('amounts: a default shows as the placeholder, − and + step from it, typing is kept until the box is left', async () => {
  render(<LogView />);
  expect(box('Coffee').value).toBe('');
  expect(box('Coffee').placeholder).toBe('0');
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  expect(box('Coffee').value).toBe('2');
  fireEvent.click(screen.getByRole('button', { name: 'Decrease Sleep' }));
  expect(box('Sleep').value).toBe('0'); // blank counts as 0, and min holds

  fireEvent.focus(box('Sleep'));
  fireEvent.change(box('Sleep'), { target: { value: '7,5' } });
  expect(box('Sleep').value).toBe('7,5');
  fireEvent.blur(box('Sleep'));
  expect(box('Sleep').value).toBe('7.5');
  fireEvent.change(box('Sleep'), { target: { value: '30' } });
  fireEvent.blur(box('Sleep'));
  expect(box('Sleep').value).toBe('24');
  fireEvent.change(box('Sleep'), { target: { value: '' } });
  fireEvent.blur(box('Sleep'));
  expect(box('Sleep').value).toBe('');
  await save();
  expect(held('2026-12-08', 'coffee')).toBe(2);
  expect(Object.keys(loggedDay('2026-12-08')?.values ?? {})).toEqual([metricId('coffee')]); // a blank isn't stored
});

test('a metric that keeps its last value shows it as the placeholder, and says which day it is from', () => {
  seedStore({
    define: (rows) => void (versionOf(rows, 'screen').when_blank = 'last'),
    log: [logged('2026-12-05', { screen: 3.75 })],
    repository: repo,
  });
  render(<LogView />);
  expect(box('Screen time').value).toBe('');
  expect(box('Screen time').placeholder).toBe('3:45');
  expect(within(card('Screen time')).getByText('Last logged on 5 Dec: shown until you log this day')).toBeTruthy();
  fireEvent.change(box('Screen time'), { target: { value: '2:00' } });
  expect(within(card('Screen time')).queryByText(/^Last logged on/)).toBeNull();
});

test('times take 3h45, 3:45 or 45m and show as h:mm', async () => {
  render(<LogView />);
  const screenTime = box('Screen time');
  expect(screenTime.placeholder).toBe('h:mm');
  expect(within(card('Screen time')).getByText('h:min')).toBeTruthy();
  fireEvent.change(screenTime, { target: { value: '3h45' } });
  fireEvent.blur(screenTime);
  expect(screenTime.value).toBe('3:45');
  fireEvent.change(screenTime, { target: { value: '45m' } });
  fireEvent.blur(screenTime);
  expect(screenTime.value).toBe('0:45');
  await save();
  expect(held('2026-12-08', 'screen')).toBe(0.75);
});

test('a fine rating stays "not rated" until touched, never 0; a tap rates it; Clear unrates it', async () => {
  render(<LogView />);
  const happy = card('Happiness');
  const slider = within(happy).getByRole('slider', { name: 'Happiness' }) as HTMLInputElement;
  expect(happy.querySelector('.slider')?.classList.contains('unset')).toBe(true);
  expect(within(happy).getByText('not rated — drag to rate')).toBeTruthy();
  expect(slider.title).toBe('not rated — drag to rate');
  expect(within(happy).queryByText('/ 10')).toBeNull(); // the words take its place
  expect(within(happy).queryByRole('button', { name: 'Clear' })).toBeNull(); // and there is nothing to clear
  expect(slider.value).toBe('5');

  fireEvent.click(slider); // tapping the waiting thumb rates it there
  expect(happy.querySelector('.slider')?.classList.contains('unset')).toBe(false);
  expect(within(happy).queryByText('not rated — drag to rate')).toBeNull();
  expect(slider.title).toBe('');
  expect(within(happy).getByText('/ 10')).toBeTruthy();
  expect(happy.querySelector('.readout')?.textContent).toBe('5.00'); // the step's decimals, so the digits stay put
  // Its box is as wide as both ends of the range, drawn unseen in its place (style.css `.steady`).
  expect({ ...(happy.querySelector('.readout') as HTMLElement).dataset }).toEqual({ widest: '0.00', widest2: '10.00' });

  fireEvent.change(slider, { target: { value: '7.25' } });
  expect(happy.querySelector('.readout')?.textContent).toBe('7.25');
  fireEvent.click(within(happy).getByRole('button', { name: 'Increase Happiness' }));
  expect(happy.querySelector('.readout')?.textContent).toBe('7.50');
  await save();
  expect(held('2026-12-08', 'happy')).toBe(7.5);

  fireEvent.click(within(happy).getByRole('button', { name: 'Clear' }));
  expect(happy.querySelector('.slider')?.classList.contains('unset')).toBe(true);
  // With nothing to clear, Clear isn't there: the bar has the focus, and "Next" finds a control that shows.
  expect(within(happy).queryByRole('button', { name: 'Clear' })).toBeNull();
  expect(document.activeElement).toBe(happy.querySelector('input[type="range"]'));
  expect(within(happy).getByText('not rated — drag to rate')).toBeTruthy();
  expect(slider.title).toBe('not rated — drag to rate');
  await save();
  expect(loggedDay('2026-12-08')).toBeUndefined(); // unrated: no value stored
});

test('a rating with up to 7 values: one button per value, in its own step; pressing the chosen one again clears it', () => {
  const energy = defOf('energy');
  putMetric({ ...energy, versions: energy.versions.map((v) => ({ ...v, min: 0, max: 3, step: 0.5 })) });
  render(<LogView />);
  const group = within(card('Energy')).getByRole('group', { name: 'Energy' });
  const buttons = within(group).getAllByRole('button');
  expect(buttons.map((b) => b.textContent)).toEqual(['0', '0.5', '1', '1.5', '2', '2.5', '3']);
  fireEvent.click(buttons[3]!);
  expect(buttons[3]!.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(buttons[3]!);
  expect(buttons.every((b) => b.getAttribute('aria-pressed') === 'false')).toBe(true);
});

test('a rating with more than 7 values (1 to 10 in whole steps) gets the slider, in its own step', () => {
  render(<LogView />);
  const slider = within(card('Energy')).getByRole('slider', { name: 'Energy' }) as HTMLInputElement;
  expect([slider.min, slider.max, slider.step]).toEqual(['1', '10', '1']);
});

test('a level named only with an emoji is said, and found, with its description; its tooltip stays', async () => {
  seedStore({ define: (rows) => wordlessLevels(rows, 'anger', ANGER_FACES) });
  render(<LogView />);
  const anger = within(card('Anger')).getByRole('group', { name: 'Anger' });
  const angry = within(anger).getByRole('button', { name: '😠 A while' });
  expect(angry.textContent).toBe('😠');
  expect(angry.title).toBe('A while');
  fireEvent.click(angry);
  expect(pressed(anger)).toEqual(['😠']);
  // A name with words is said alone: its description is the tooltip.
  seedStore();
  expect(screen.queryByRole('button', { name: 'Moderate A while' })).toBeNull();
});

test('levels: none is chosen on a new day, the lowest is the hint; pressing the chosen one again takes it back', async () => {
  render(<LogView />);
  const anger = () => within(card('Anger')).getByRole('group', { name: 'Anger' });
  const none = () => within(anger()).getByRole('button', { name: 'None' });
  expect(pressed(anger())).toEqual([]);
  expect(none().classList.contains('suggested')).toBe(true);
  expect(none().title).toBe('What a day with nothing logged shows: press it to log it');
  expect(within(anger()).getByRole('button', { name: 'High' }).title).toBe('Most of the day');
  fireEvent.click(within(anger()).getByRole('button', { name: 'Moderate' }));
  expect(pressed(anger())).toEqual(['Moderate']);
  fireEvent.click(within(anger()).getByRole('button', { name: 'Moderate' }));
  expect(pressed(anger())).toEqual([]);
  fireEvent.click(none());
  await save();
  expect(loggedDay('2026-12-08')?.values[metricId('anger')]?.level_id).toBe(levelId('anger', 'None'));
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(pressed(anger())).toEqual(['Low']);
});

test('the category counts and the This week lines follow the draft before it is saved', () => {
  render(<LogView />);
  const count = document.querySelector('section.cat .catcount')!; // Body's, the first category
  expect(count.textContent).toBe('0 / 4 done'); // coffee's 0 is only a hint
  fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Done' }));
  expect(count.textContent).toBe('1 / 4 done');
  expect(within(card('Gym')).getByText('This week: 2 of 2 days · ideal 3 days')).toBeTruthy();
  expect(card('Gym').querySelector('.meter')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Increase Sleep' }));
  fireEvent.click(screen.getByRole('button', { name: 'Increase Screen time' }));
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  expect(count.classList.contains('full')).toBe(true);
  expect(count.textContent).toBe('4 / 4 done');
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
  expect(within(card('Sleep')).getByText('Logged when it was measured another way')).toBeTruthy();
  expect(within(card('Sleep')).getByText('min')).toBeTruthy(); // drawn with the version of its day
});

test('a save that fails says why, keeps the value, and Retry saves it', async () => {
  vi.spyOn(repo, 'saveValues').mockRejectedValueOnce(new Error("can't reach the tracker server"));
  render(<LogView />);
  const retry = button('Retry');
  expect(retry.hidden).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  await save();
  expect(status()).toBe("Not saved: can't reach the tracker server");
  expect(retry.hidden).toBe(false);
  expect(box('Coffee').value).toBe('1');
  await settle(() => fireEvent.click(retry));
  expect(status()).toBe('Saved for 8 Dec at 12:00');
  expect(retry.hidden).toBe(true);
  expect(held('2026-12-08', 'coffee')).toBe(1);
});

test('a value the server refuses is not saved, with its reason', async () => {
  render(<LogView />);
  fireEvent.change(box('Coffee'), { target: { value: '2.5' } });
  await save();
  expect(status()).toBe('Not saved: Coffee must be a whole number');
  expect(button('Retry').hidden).toBe(false);
});

test('Delete this day asks first, then empties the day', async () => {
  render(<LogView />);
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(box('Sleep').value).toBe('7');

  confirm.mockReturnValueOnce(false);
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Delete this day' })));
  expect(box('Sleep').value).toBe('7');

  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Delete this day' })));
  expect(confirm).toHaveBeenLastCalledWith('Delete everything logged for Monday, 7 December 2026?');
  expect(status()).toBe('Deleted');
  expect(box('Sleep').value).toBe('');
  expect(box('Coffee').value).toBe('');
  expect(box('Coffee').placeholder).toBe('0');
  expect(button('Delete this day').hidden).toBe(true);
  expect(await repo.getLog()).toEqual([]);
});

test("the reminder lists last week's days with blank required values, and opens them", async () => {
  render(<LogView />);
  const reminder = document.querySelector('.reminder') as HTMLElement;
  // Sleep and the gym are required: blank from the 1st to the 6th, newest first; today is not over yet, and the 7th
  // has them.
  expect(
    within(reminder)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['Sun 6 Dec', 'Sat 5 Dec', 'Fri 4 Dec', 'Thu 3 Dec', 'Wed 2 Dec', 'Tue 1 Dec', 'See all']);
  await settle(() => fireEvent.click(within(reminder).getByRole('button', { name: 'Sun 6 Dec' })));
  expect(screen.getByText(longDate('2026-12-06'))).toBeTruthy();
  fireEvent.click(within(document.querySelector('.reminder') as HTMLElement).getByRole('button', { name: 'See all' }));
  expect(showView).toHaveBeenCalledWith('missing', undefined);

  const days = ['01', '02', '03', '04', '05', '06'].map((d) => '2026-12-' + d);
  act(() =>
    setSkipped(
      days.flatMap((day) => [
        { day, metric: metricId('sleep') },
        { day, metric: metricId('gym') },
      ]),
    ),
  );
  expect(document.querySelector('.reminder')).toBeNull();
});

test('the jump bar has a chip per category', () => {
  render(<LogView />);
  const nav = screen.getByRole('navigation', { name: 'Jump to a category' });
  expect(
    within(nav)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['Body', 'Mood']);
});

test('with no metrics at all the day still opens, with no cards and no categories', () => {
  seedStore({ defs: { metrics: [] } });
  loadDay('2026-12-08');
  render(<LogView />);
  expect(document.getElementById('day-label')?.textContent).toBe(longDate('2026-12-08'));
  expect(document.querySelectorAll('.metric')).toHaveLength(0);
  expect(document.querySelectorAll('#catnav .chip')).toHaveLength(0);
});

test('each card’s menu opens the editor of its metric, the open day saved first', async () => {
  render(
    <>
      <LogView />
      <EditorHost />
    </>,
  );
  const card = document.getElementById('card-' + metricId('sleep'))!;
  fireEvent.click(within(card).getByLabelText('Options for Sleep'));
  await act(async () => fireEvent.click(within(card).getByRole('button', { name: 'Edit' })));
  expect(within(screen.getByRole('dialog')).getByRole('heading', { level: 2 }).textContent).toBe('Preview and save');
  expect((card.querySelector('details.cardmenu') as HTMLDetailsElement).open).toBe(false);
  act(() => closeEditor());
});

test('a choice in a card’s menu leaves the focus on its ⋯, where a dialog it opens gives it back on closing', async () => {
  render(<LogView />); // no dialog drawn: the focus as the menu leaves it
  const card = document.getElementById('card-' + metricId('sleep'))!;
  const menu = within(card).getByLabelText('Options for Sleep');
  for (const choice of ['Edit', 'History', 'Pause…', 'Delete']) {
    fireEvent.click(menu);
    const button = within(card).getByRole('button', { name: choice });
    button.focus();
    await act(async () => fireEvent.click(button));
    expect(document.activeElement, choice).toBe(menu);
    expect((card.querySelector('details.cardmenu') as HTMLDetailsElement).open).toBe(false);
  }
  act(() => closeEditor());
});

test('each card’s menu opens its metric’s History', async () => {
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
  expect((card.querySelector('details.cardmenu') as HTMLDetailsElement).open).toBe(false);
  act(() => closeEditor());
});

test('Archive in a card’s menu happens at once, with Undo; Delete asks first when something is logged', async () => {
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
  expect(confirm).not.toHaveBeenCalled();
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

  // Gym has a value: the two questions open (DeleteDialog.test.tsx), and nothing is deleted yet.
  act(() => closeNotice());
  await choose('gym', 'Gym', 'Delete');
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
  expect(button('Delete this day').hidden).toBe(true);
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
  // Body's count is still of its 4 metrics, Gym (required) and Screen time included, though they are not shown.
  expect(document.querySelector('section.cat .catcount')!.textContent).toBe('0 / 4 done');
  // Of the hidden ones only Gym is required: the optional ones with nothing logged are not counted.
  expect(screen.getByText(/hides \d+ still to answer/).closest('p')!.textContent).toBe(
    'Morning hides 1 still to answer' + 'Show all',
  );
  // The reminder still asks for Gym's days: a list hides cards, never what is missing.
  expect(document.querySelector('.reminder')).not.toBeNull();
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
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Delete the whole day' })));
  // Coffee, Anger and Gym have values on the 7th, outside Morning.
  expect(confirm).toHaveBeenLastCalledWith(
    'Delete everything logged for Monday, 7 December 2026, every metric included? 3 values are not on screen: Morning doesn’t show them.',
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
  expect(screen.getByText(/still to answer/).textContent).toBe('Evening hides 1 still to answer');
  // Gym answered (from the All view), the line goes.
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'All' })));
  await settle(() => fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Done' })));
  await settle(() => fireEvent.click(within(chips()!).getByRole('button', { name: 'Evening' })));
  expect(screen.queryByText(/still to answer/)).toBeNull();
});

test('Pause… from a card’s menu: its questions, then the card greyed with "Paused until", Resume, and Undo', async () => {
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
  expect(within(dialog).getByLabelText('From')).toHaveProperty('value', '2026-12-08');
  fireEvent.change(within(dialog).getByLabelText('Until (optional)'), { target: { value: '2026-12-07' } });
  expect(within(dialog).getByRole('button', { name: 'Pause' })).toHaveProperty('disabled', true);
  expect(dialog.textContent).toContain('The last paused day can’t be before the first.');
  fireEvent.change(within(dialog).getByLabelText('Until (optional)'), { target: { value: '2026-12-10' } });
  await settle(() => fireEvent.click(within(dialog).getByRole('button', { name: 'Pause' })));

  expect(screen.queryByRole('dialog')).toBeNull();
  expect(sleep().classList.contains('is-paused')).toBe(true);
  expect(sleep().textContent).toContain('Paused until 10 Dec');
  expect(bar().textContent).toContain('Sleep is paused until 10 Dec.');
  expect(await pausesOf()).toEqual([['2026-12-08', '2026-12-10']]);
  // The card can still be answered.
  fireEvent.change(box('Sleep'), { target: { value: '6' } });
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
  fireEvent.click(screen.getByRole('button', { name: 'Pause the category Mood…' }));
  const dialog = screen.getByRole('dialog', { name: 'Pause the category Mood' });
  expect(dialog.textContent).toContain('This pauses 4 metrics in use.');
  await settle(() => fireEvent.click(within(dialog).getByRole('button', { name: 'Pause' })));
  expect(bar().textContent).toContain('4 metrics of Mood are paused until resumed.');
  expect(screen.getByRole('button', { name: 'Resume the category Mood' })).toBeTruthy();
  expect(document.querySelectorAll('.metric.is-paused')).toHaveLength(4);

  fireEvent.click(screen.getByRole('button', { name: 'Pause everything…' }));
  await settle(() =>
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Pause everything' })).getByRole('button', { name: 'Pause' }),
    ),
  );
  expect(bar().textContent).toContain(
    '4 metrics are paused until resumed. 4 were already paused on some of those days',
  );
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Resume everything' })));
  expect(bar().textContent).toContain('8 metrics are resumed from today.');
  expect(document.querySelectorAll('.metric.is-paused')).toHaveLength(0);
});

test('Skip from a card’s menu: "Skipped" with Ask again, said apart from No or 0, with Undo in the message', async () => {
  render(
    <>
      <LogView />
      <NoticeBar />
    </>,
  );
  const bar = () => document.querySelector('.noticebar') as HTMLElement;
  const gym = () => card('Gym');
  const total = () => Number(/\/ (\d+)/.exec(gym().closest('section')!.querySelector('.catcount')!.textContent!)![1]);
  const before = total();
  fireEvent.click(within(gym()).getByLabelText('Options for Gym'));
  const skip = within(gym()).getByRole('button', { name: 'Skip: not due, or couldn’t' });
  // Its words tell it from No: "No or 0 means you didn't do it".
  expect(skip.getAttribute('title')).toMatch(/^No or 0 means you didn’t do it\. Skip means it wasn’t due/);
  await settle(() => fireEvent.click(skip));
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-08', metric: metricId('gym') }]);
  expect(gym().textContent).toContain('Skipped: it wasn’t due, or you couldn’t');
  expect(bar().textContent).toContain('Gym is skipped on ' + longDate('2026-12-08') + '.');
  // Skipped, a card is no longer counted as still to do.
  expect(total()).toBe(before - 1);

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
  expect(box('Sleep').value).toBe('7');
  expect(readingOn(defOf('sleep'), '2026-12-07')).toMatchObject({ kind: 'logged', value: 7 });
  expect(readingOn(defOf('happy'), '2026-12-07').kind).toBe('skipped');

  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Ask for this day again' })));
  expect(await repo.listSkipped()).toEqual([]);
  expect(card('Happiness').textContent).not.toContain('Skipped');
  // The message's Undo skips it again.
  await settle(() => fireEvent.click(within(bar()).getByRole('button', { name: 'Skip it again' })));
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-07', metric: null }]);
});

test('a category with nothing to answer, the day skipped whole, shows no count, not "0 / 0 done"', async () => {
  render(<LogView />);
  const count = () => card('Sleep').closest('section')!.querySelector('.catcount');
  expect(count()!.textContent).toBe('0 / 4 done');
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Skip this day' })));
  expect(document.querySelectorAll('section.cat').length).toBeGreaterThan(1);
  expect(document.querySelector('.catcount')).toBeNull();
  expect(screen.queryByText(/0 \/ 0/)).toBeNull();
  // A card answered on the skipped day counts again, alone.
  fireEvent.change(box('Sleep'), { target: { value: '7' } });
  expect(count()!.textContent).toBe('1 / 1 done');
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
  const bar = within(sleep).getByRole('slider', { name: 'Sleep' }) as HTMLInputElement;
  expect([bar.min, bar.max, bar.step]).toEqual(['0', '24', '0.5']);
  expect(sleep.querySelector('.sliderhead')!.textContent).toContain('/ 24.0h');
  expect(within(sleep).queryByText('not rated')).toBeNull(); // an amount is logged, not rated
  fireEvent.change(bar, { target: { value: '7.5' } });
  // Happiness goes from 0 to 10 in 0.25s: a number typed between two steps lands on the nearest, which can be saved.
  fireEvent.change(box('Happiness'), { target: { value: '7.3' } });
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
  // Nothing before Sleep is answered, and nothing moves by itself.
  expect(next()).toBeNull();
  fireEvent.change(box('Sleep'), { target: { value: '7' } });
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
  fireEvent.change(box('Sleep'), { target: { value: '7' } });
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
