// @vitest-environment jsdom
// The celebration of a reached goal, by pressing: when it comes after each way of writing, over whatever is open and in whatever
// section, what it says and how it is closed, and when there is none. The confetti is not drawn here: jsdom has no animations.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { repository, setEvents, setYearGoals, yearGoals } from '../../data';
import type { YearGoalKind, YearGoalRow } from '../../model/types';
import { registerNav } from '../../nav';
import { Questions } from '../../parts/QuestionSheet';
import { NoticeBar } from '../../shell/NoticeBar';
import { closeNotice } from '../../shell/notice';
import { fakeToday } from '../../testing/clock';
import { seedStore } from '../../testing/fixtures';
import { goalRows, yearGoal } from '../../testing/yearGoals';
import { showSide, sideHashParts, startTimeline } from '../side';
import { TimelineView } from '../TimelineView';
import { pageGoals, pageParty } from './desk';
import { GoalReached } from './GoalReached';
import { closeGoal, openedGoal } from './open';

const next = goalRows();
type Written = Parameters<typeof yearGoal>[2];
const goal = (kind: YearGoalKind, name: string, over: Partial<YearGoalRow> = {}, written: Written = []) =>
  yearGoal(kind, { name, checked_on: '2027-01-01', ...over }, written, next);
const ENDED = { last_day: '2027-06-30' } as const;
const AVERAGE = { direction: 'up', decimals: 1, ...ENDED } as const;
const WEIGHT = { target: 75, start_value: 82, direction: 'down', counts: 'end', unit: 'kg' } as const;

beforeEach(() => {
  closeNotice();
  history.replaceState(null, '', '#timeline&side=goals');
  window.scrollBy = vi.fn();
  Element.prototype.scrollBy = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  fakeToday('2027-07-17');
  window.matchMedia = vi.fn((query: string) => ({ matches: /min-width|pointer: fine/.test(query) }) as MediaQueryList);
  registerNav({ showView: async () => {}, saveHash: () => {}, openView: () => 'timeline' });
  startTimeline({ view: 'timeline', side: 'goals' });
  seedStore({
    yearGoals: [
      goal('sum', 'Read 5 books', { target: 5, unit: 'books' }, [['2027-02-01', 4]]),
      goal('sum', 'Save up', { target: 5000, unit: '€' }, [['2027-02-01', 4900]]),
      goal('checklist', 'See places', {}, [['Oslo', '2027-02-01'], ['Faro', null]]), // prettier-ignore
      goal('once', 'Run a marathon'),
      goal('once', 'Learn to swim', { on_timeline: 0 }),
      goal('average', 'End with 8', { ...AVERAGE, target: 8 }, [['2027-02-01', 8.5]]),
      goal('average', 'End with 9', { ...AVERAGE, target: 9 }, [['2027-02-01', 8.5]]),
      goal('value', 'Weigh 75 kg', { ...WEIGHT, ...ENDED }, [['2027-06-01', 74]]),
    ],
  });
});
afterEach(async () => {
  await act(async () => {
    await closeGoal();
    if (pageParty.get()) pageParty.close();
    pageGoals.closeBox();
  });
});

const show = () =>
  render(
    <>
      <TimelineView open />
      <GoalReached />
      <NoticeBar />
      <Questions />
    </>,
  );
const press = async (button: HTMLElement) => act(async () => void fireEvent.click(button));
const card = (name: string) => within(screen.getByRole('heading', { name, level: 4 }).closest('article')!);
const plusOne = () => press(card('Read 5 books').getByRole('button', { name: 'Add 1: Read 5 books' }));
const party = () => screen.queryByRole('dialog', { name: /^Goal reached: / });
const comes = async (name: string) => within(await screen.findByRole('dialog', { name: 'Goal reached: ' + name }));
/** Long enough for one to come if it was going to. */
const wait = (ms = 600) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const line = (name: string) => screen.getByRole('button', { name });
const idOf = (name: string) => yearGoals().find((g) => g.goal.name === name)!.goal.id;

test('“+1” that reaches it: once the presses stop, with what was done, its event and until when it can go on', async () => {
  show();
  await plusOne();
  expect(card('Read 5 books').getByText('Reached')).toBeTruthy();
  expect(party()).toBeNull();
  // Two more within the wait count, and the sheet comes after them.
  await plusOne();
  await plusOne();
  const sheet = await comes('Read 5 books');
  expect(card('Read 5 books').getByRole('button', { name: '7, change it: Read 5 books' })).toBeTruthy();
  expect(sheet.getByText('7 books in 6 and a half months, 5 and a half months before your day')).toBeTruthy();
  expect(sheet.getByText('It is on your Timeline, today')).toBeTruthy();
  expect(sheet.getByText('You can go on adding until 31 December.')).toBeTruthy();
  expect(document.activeElement).toBe(sheet.getByRole('button', { name: 'Great!' }));
  // “Reduce motion”, which is what jsdom looks like, has the sheet with no confetti.
  expect(document.querySelector('.confetti')).toBeNull();
  await press(sheet.getByRole('button', { name: 'Great!' }));
  expect(party()).toBeNull();
  // Reached again the same day, it isn't celebrated twice.
  await press(screen.getByRole('button', { name: /^Undo/ }));
  await plusOne();
  await wait();
  expect(party()).toBeNull();
});

test('Undo before it comes: none, and nothing is asked', async () => {
  show();
  await plusOne();
  await press(await screen.findByRole('button', { name: /^Undo/ }));
  await wait();
  expect(party()).toBeNull();
  expect(document.querySelector('dialog[open]')).toBeNull();
  // The next press does reach it.
  await plusOne();
  await comes('Read 5 books');
});

test('an entry of the box, the last item and “I did it!” open it at once, each for what it is', async () => {
  show();
  await press(card('Save up').getByRole('button', { name: 'Add: Save up' }));
  const box = () => within(document.querySelector<HTMLElement>('.goal-box')!);
  await act(async () => {
    fireEvent.change(box().getByRole('textbox', { name: 'Save up' }), { target: { value: '150' } });
  });
  await press(box().getByRole('button', { name: /^Done/ }));
  let sheet = await comes('Save up');
  expect(sheet.getByText('5,050 € in 6 and a half months, 5 and a half months before your day')).toBeTruthy();
  await press(sheet.getByRole('button', { name: 'Great!' }));

  await press(card('See places').getByRole('checkbox', { name: 'Faro' }));
  sheet = await comes('See places');
  // With nothing left in the list there is nothing to go on with.
  expect(sheet.queryByText(/You can go on/)).toBeNull();
  await act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' }));
  await act(async () => {
    document.querySelector('dialog[open]')?.dispatchEvent(new Event('cancel', { cancelable: true }));
  });
  expect(party()).toBeNull();

  await press(card('Run a marathon').getByRole('button', { name: 'I did it!: Run a marathon' }));
  await act(async () => {
    const words = box().getByRole('textbox', { name: 'This is how your Timeline will say it' });
    fireEvent.change(words, { target: { value: 'I ran a marathon' } });
  });
  await press(box().getByRole('button', { name: /I did it!/ }));
  sheet = await comes('I ran a marathon');
  expect(sheet.getByText('It was your goal since January')).toBeTruthy();
  expect(sheet.getByText('It is on your Timeline, today')).toBeTruthy();
  await press(sheet.getByRole('button', { name: 'Great!' }));

  // With its switch off, it has no event to go to.
  await press(card('Learn to swim').getByRole('button', { name: 'I did it!: Learn to swim' }));
  await press(box().getByRole('button', { name: /I did it!/ }));
  sheet = await comes('Learn to swim');
  expect(sheet.queryByText(/on your Timeline/)).toBeNull();
});

test('in the goal, open, its sheet closes first; “See” goes to its event', async () => {
  show();
  await press(line('See places'));
  await waitFor(() => expect(openedGoal()).toBe(idOf('See places')));
  const open = within(screen.getByRole('dialog', { name: /See places/ }));
  await press(open.getByRole('checkbox', { name: 'Faro' }));
  const sheet = await comes('See places');
  expect(openedGoal()).toBeNull();
  expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
  await press(sheet.getByRole('button', { name: 'See it on the Timeline' }));
  expect(party()).toBeNull();
  await waitFor(() => expect(sideHashParts()).toEqual([]));
});

test('with a box open it waits until that closes, and on the other side it opens there', async () => {
  show();
  await plusOne();
  await press(card('Save up').getByRole('button', { name: 'Add: Save up' }));
  await wait();
  expect(party()).toBeNull();
  await press(card('Save up').getByRole('button', { name: 'Close: Save up' }));
  await comes('Read 5 books');
  await press(screen.getByRole('button', { name: 'Great!' }));

  await press(card('See places').getByRole('checkbox', { name: 'Faro' }));
  act(() => showSide('events'));
  await comes('See places');
});

test.each([['End with 8'], ['Weigh 75 kg']])(
  '%s, met as its term ended, is celebrated the first time it is opened, and only then',
  async (name) => {
    show();
    // Never by itself: not as the page starts, nor with another one opened.
    await wait();
    expect(party()).toBeNull();
    await press(line(name));
    const sheet = await comes(name);
    expect(openedGoal()).toBeNull();
    expect(sheet.queryByText(/You can go on/)).toBeNull();
    // It was known before it was written down as seen, which is what takes it off the Log's notice.
    await waitFor(() => expect(yearGoals().find((g) => g.goal.name === name)!.goal.checked_on).toBe('2027-07-17'));
    await press(sheet.getByRole('button', { name: 'Great!' }));
    await press(line(name));
    await waitFor(() => expect(openedGoal()).toBe(idOf(name)));
    await wait();
    expect(party()).toBeNull();
  },
);

test('one whose term ended without it is not, nor one that was already seen, in another session too', async () => {
  show();
  await press(line('End with 9'));
  await waitFor(() => expect(openedGoal()).toBe(idOf('End with 9')));
  await wait();
  expect(party()).toBeNull();
  await act(() => closeGoal());

  await act(async () => {
    await repository().seeYearGoal(idOf('End with 8'));
    setYearGoals(await repository().getYearGoals());
  });
  await press(line('End with 8'));
  await waitFor(() => expect(openedGoal()).toBe(idOf('End with 8')));
  await wait();
  expect(party()).toBeNull();
});

test('a goal that comes back reached, restored or with a file, is not celebrated', async () => {
  show();
  await act(async () => {
    const repo = repository();
    await repo.addGoalEntry(idOf('Read 5 books'), { day: '2027-07-01', amount: 1 });
    await repo.deleteYearGoal(idOf('Read 5 books'));
    setYearGoals(await repo.getYearGoals());
  });
  expect(screen.queryByRole('button', { name: 'Read 5 books' })).toBeNull();
  const id = (await repository().getYearGoals()).deleted[0]!.goal.goal.id;
  await act(async () => {
    await repository().restoreYearGoal(id);
    setYearGoals(await repository().getYearGoals());
    setEvents(await repository().listEvents());
  });
  expect(line('Read 5 books')).toBeTruthy();
  await wait();
  expect(party()).toBeNull();
});
