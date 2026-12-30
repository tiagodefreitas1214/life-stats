// @vitest-environment jsdom
// Writing in a goal on its card, by pressing: the button that opens its box and closes it, what each kind is written with, the
// day and the note, "+1" and its total, the items of a checklist, and where the focus goes.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { NoticeBar } from '../../shell/NoticeBar';
import { closeNotice } from '../../shell/notice';
import { yearGoals } from '../../data';
import type { YearGoalKind, YearGoalRow } from '../../model/types';
import { registerNav } from '../../nav';
import { fakeToday } from '../../testing/clock';
import { seedStore } from '../../testing/fixtures';
import { goalRows, yearGoal } from '../../testing/yearGoals';
import { startTimeline } from '../side';
import { TimelineView } from '../TimelineView';
import { pageGoals } from './desk';

const next = goalRows();
type Written = Parameters<typeof yearGoal>[2];
const goal = (kind: YearGoalKind, name: string, over: Partial<YearGoalRow> = {}, written: Written = []) =>
  yearGoal(kind, { name, ...over }, written, next);
const weight = { target: 75, start_value: 82, direction: 'down', counts: 'end', unit: 'kg', decimals: 1 } as const;

beforeEach(() => {
  closeNotice();
  window.scrollBy = vi.fn();
  fakeToday('2027-07-17');
  window.matchMedia = vi.fn((query: string) => ({ matches: /min-width|pointer: fine/.test(query) }) as MediaQueryList);
  registerNav({ showView: () => {}, saveHash: () => {} });
  startTimeline({ view: 'timeline', side: 'goals' });
  seedStore({
    yearGoals: [
      goal('sum', 'Save up', { target: 5000, unit: '€' }, [['2027-02-01', 50], ['2027-03-01', 100], ['2027-04-01', 2000]]), // prettier-ignore
      goal('sum', 'Visit 5 countries', { target: 5, unit: 'countries' }, [['2027-06-14', 3]]),
      goal('value', 'Weigh 75 kg', weight, [['2027-07-10', 77.6]]),
      goal('average', 'End with 8', { target: 8, direction: 'up', decimals: 1 }, [['2027-02-01', 8]]),
      goal('checklist', 'See places', {}, ['Oslo', 'Faro', 'Braga', 'Dublin', 'Cork', 'Aveiro', 'Gijón'].map((n) => [n, null])), // prettier-ignore
      goal('once', 'Run a marathon'),
      goal('sum', 'Starts later', { target: 5, first_day: '2027-09-01' }),
    ],
  });
});

const show = () =>
  render(
    <>
      <TimelineView open />
      <NoticeBar />
    </>,
  );
const card = (name: string) => within(screen.getByRole('heading', { name, level: 4 }).closest('article')!);
const box = () => document.querySelector<HTMLElement>('.goal-box');
const inBox = () => within(box()!);
const press = async (button: HTMLElement) => act(async () => void fireEvent.click(button));
const open = (name: string, word: string) => press(card(name).getByRole('button', { name: `${word}: ${name}` }));
const number = (name: string) => inBox().getByRole<HTMLInputElement>('textbox', { name });
const type = (field: HTMLElement, value: string) =>
  act(async () => void fireEvent.change(field, { target: { value } }));
const done = () => press(inBox().getByRole('button', { name: /^Done/ }));
const says = () => document.querySelector('.goal-will')!.textContent;
const message = () => document.querySelector('.noticebar')?.textContent ?? '';
const said = (name: string) => card(name).getByRole('heading').closest('article')!.querySelector('.goal-number')!.textContent!.trim(); // prettier-ignore
const entries = (name: string) => yearGoals().find((g) => g.goal.name === name)!.entries;

test('a sum opens its box right there with the number ready, says what it will do, and Done writes it', async () => {
  show();
  await open('Save up', 'Add');
  expect(document.activeElement).toBe(number('Save up'));
  expect(card('Save up').getByRole('button', { name: 'Close: Save up' }).getAttribute('aria-expanded')).toBe('true');
  expect(says()).toBe('');
  await type(number('Save up'), '200');
  await waitFor(() => expect(says()).toBe('You will have 2,350 €'));
  await press(inBox().getByRole('button', { name: 'Take away' }));
  await waitFor(() => expect(says()).toBe('You will have 1,950 €'));
  await press(inBox().getByRole('button', { name: 'Add' }));
  // The user's own usual amounts, once three differ.
  expect(within(inBox().getByRole('group', { name: 'Your usual values' })).getAllByRole('button').map((b) => b.textContent)) // prettier-ignore
    .toEqual(['50 €', '100 €', '2,000 €']);
  await press(inBox().getByRole('button', { name: '100 €' }));
  expect(number('Save up').value).toBe('100');
  await press(inBox().getByRole('button', { name: 'Increase Save up' }));
  expect(number('Save up').value).toBe('101');
  await press(inBox().getByRole('button', { name: 'Done, 101 €: Save up' }));
  await waitFor(() => expect(box()).toBeNull());
  expect(said('Save up')).toBe('2,251 € of 5,000 €');
  expect(message()).toContain('2,251 € of 5,000 €');
  expect(document.activeElement).toBe(card('Save up').getByRole('button', { name: 'Add: Save up' }));
});

test('the day comes from a calendar of its term, and the note is a line to write in', async () => {
  show();
  await open('End with 8', 'Result');
  await type(number('End with 8'), '7,5');
  await waitFor(() => expect(says()).toBe('The average will go from 8 to 7.75'));
  await press(inBox().getByRole('button', { name: 'Today, when you did it' }));
  const calendar = screen.getByRole('dialog', { name: 'When you did it' });
  await press(within(calendar).getByRole('button', { name: /10 July/ }));
  expect(screen.queryByRole('dialog', { name: 'When you did it' })).toBeNull();
  expect(inBox().getByRole('button', { name: '10 July, when you did it' })).toBeTruthy();
  await press(inBox().getByRole('button', { name: 'Note' }));
  const note = inBox().getByRole('textbox', { name: 'Note for End with 8' });
  expect(document.activeElement).toBe(note);
  await type(note, 'History exam');
  await act(async () => void fireEvent.keyDown(note, { key: 'Enter' }));
  await waitFor(() => expect(box()).toBeNull());
  expect(entries('End with 8').at(-1)).toMatchObject({ day: '2027-07-10', amount: 7.5, note: 'History exam' });
});

test('a value starts from the last one, which Done keeps as it is', async () => {
  show();
  await open('Weigh 75 kg', 'Write');
  expect(number('Weigh 75 kg').placeholder).toBe('77.6');
  await waitFor(() => expect(says()).toBe('2.6 kg to go'));
  await press(inBox().getByRole('button', { name: 'Decrease Weigh 75 kg' }));
  await waitFor(() => expect(says()).toBe('2.5 kg to go'));
  await done();
  await waitFor(() => expect(said('Weigh 75 kg')).toBe('77.5 kg 2.5 kg to go'));
});

test('“+1” writes at once and its total opens the box, where less says what goes and more asks when', async () => {
  show();
  const trips = () => card('Visit 5 countries');
  await press(trips().getByRole('button', { name: 'Add 1: Visit 5 countries' }));
  await waitFor(() => expect(said('Visit 5 countries')).toBe('4 of 5 countries'));
  expect(message()).toContain('4 of 5 countries');
  await press(trips().getByRole('button', { name: '4, change it: Visit 5 countries' }));
  await waitFor(() => expect(says()).toBe('Latest: 17 Jul'));
  expect(inBox().queryByRole('button', { name: /when you did it/ })).toBeNull();
  await press(inBox().getByRole('button', { name: 'Decrease Visit 5 countries' }));
  await waitFor(() => expect(says()).toBe('The one from 17 Jul goes'));
  for (let i = 0; i < 2; i++) await press(inBox().getByRole('button', { name: 'Increase Visit 5 countries' }));
  await waitFor(() => expect(says()).toBe('You will have 5 of 5 countriesWith this you reach it.'));
  expect(inBox().getByRole('button', { name: 'Today, when you did it' })).toBeTruthy();
  expect(inBox().getByRole('button', { name: 'Note' })).toBeTruthy();
});

test('one that is reached stays where it was with its button, out of what is counted, until the user goes elsewhere', async () => {
  const { rerender } = show();
  const heading = () => document.querySelector('.goal-heading .hint')!.textContent;
  expect(heading()).toContain('7 goals');
  await press(card('Visit 5 countries').getByRole('button', { name: '3, change it: Visit 5 countries' }));
  await type(number('Visit 5 countries'), '6');
  await done();
  await waitFor(() => expect(heading()).toContain('6 goals'));
  expect(card('Visit 5 countries').getByText('Reached')).toBeTruthy();
  expect(card('Visit 5 countries').getByRole('button', { name: 'Add 1: Visit 5 countries' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Reached' })).toBeNull();
  rerender(<TimelineView open={false} />);
  rerender(<TimelineView open />);
  const reached = screen.getByRole('heading', { name: 'Reached' }).closest('section')!;
  expect(within(reached).getByText('Visit 5 countries')).toBeTruthy();
  expect(document.querySelectorAll('.goal-cards .goal-name')).toHaveLength(6);
});

test('a press on an item ticks it: the next one takes its place and the focus, and a double press ticks one', async () => {
  show();
  const items = () =>
    card('See places')
      .getAllByRole('checkbox')
      .map((c) => c.textContent);
  expect(items()).toEqual(['Aveiro', 'Braga', 'Cork', 'Dublin', 'Faro']);
  expect(card('See places').getByText('7 to go')).toBeTruthy();
  const braga = card('See places').getByRole('checkbox', { name: 'Braga' });
  braga.focus();
  await press(braga);
  await waitFor(() => expect(items()).toEqual(['Aveiro', 'Cork', 'Dublin', 'Faro', 'Gijón']));
  expect(document.activeElement!.textContent).toBe('Cork');
  await act(async () => void fireEvent.click(document.activeElement!, { detail: 2 }));
  expect(items()).toContain('Cork');
  expect(message()).toContain('Braga, done today');
  await press(screen.getByRole('button', { name: 'Undo what was written last in See places' }));
  await waitFor(() => expect(items()).toContain('Braga'));
  // Down to none: only their names, in one line.
  for (let i = 0; i < 7; i++) {
    const [first] = card('See places').getAllByRole('checkbox');
    const { length } = yearGoals()
      .find((g) => g.goal.name === 'See places')!
      .items.filter((x) => x.done_on);
    await press(first!);
    await waitFor(() => expect(said('See places')).toBe(`${length + 1} of 7`));
  }
  expect(card('See places').queryByRole('checkbox')).toBeNull();
  expect(card('See places').getByText('Aveiro, Braga, Cork, Dublin, Faro, Gijón and Oslo')).toBeTruthy();
});

test('“I did it!” asks the day and what the Timeline will say', async () => {
  show();
  await open('Run a marathon', 'I did it!');
  const words = inBox().getByRole<HTMLInputElement>('textbox', { name: 'This is how your Timeline will say it' });
  expect(words.value).toBe('Run a marathon');
  await type(words, 'I ran a marathon');
  await press(inBox().getByRole('button', { name: 'I did it!: Run a marathon' }));
  await waitFor(() => expect(said('Run a marathon')).toBe('Done!'));
  expect(yearGoals().find((g) => g.goal.name === 'Run a marathon')!.goal.done_words).toBe('I ran a marathon');
  expect(box()).toBeNull();
});

test('Esc, a press outside and another goal close it, store nothing, and Recover brings back what was typed', async () => {
  show();
  await open('Save up', 'Add');
  await act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' }));
  expect([box(), message()]).toEqual([null, '']); // nothing was in it
  expect(document.activeElement).toBe(card('Save up').getByRole('button', { name: 'Add: Save up' }));

  await open('Save up', 'Add');
  await type(number('Save up'), '200');
  await open('End with 8', 'Result');
  expect(document.querySelectorAll('.goal-box')).toHaveLength(1);
  expect(message()).toContain('200 € wasn’t saved in Save up');
  await press(screen.getByRole('button', { name: 'Recover 200 € in Save up' }));
  await waitFor(() => expect(number('Save up').value).toBe('200'));
  expect(entries('Save up')).toHaveLength(3);

  await press(screen.getByRole('heading', { name: 'Timeline' }));
  expect(box()).toBeNull();
  expect(pageGoals.isUnsaved()).toBe(false);
});

test('Recover shows a goal that the search hides', async () => {
  show();
  await open('Save up', 'Add');
  await type(number('Save up'), '200');
  await press(screen.getByRole('button', { name: 'Search goals' }));
  await type(screen.getByRole('searchbox'), 'marathon');
  expect(screen.queryByRole('heading', { name: 'Save up' })).toBeNull();
  await press(screen.getByRole('button', { name: 'Recover 200 € in Save up' }));
  await waitFor(() => expect(number('Save up').value).toBe('200'));
});

test('one that hasn’t started has nothing to press but its name, which opens it, and its menu', () => {
  show();
  expect(card('Starts later').getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Starts later', 'Options for Starts later']); // prettier-ignore
});
