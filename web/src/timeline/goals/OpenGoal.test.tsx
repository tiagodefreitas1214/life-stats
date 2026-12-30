// @vitest-environment jsdom
// A goal, open, by pressing: what its sheet says from the top, the address and the ways to close it, what was written in it
// changed in place, the second page of a long one, and the whole list of a checklist, where nothing moves as it is pressed.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { yearGoals } from '../../data';
import type { YearGoalKind, YearGoalRow } from '../../model/types';
import { registerNav, saveHash } from '../../nav';
import { hashFor, readHash } from '../../shell/hash';
import { NoticeBar } from '../../shell/NoticeBar';
import { closeNotice } from '../../shell/notice';
import { fakeToday } from '../../testing/clock';
import { seedStore } from '../../testing/fixtures';
import { goalRows, yearGoal } from '../../testing/yearGoals';
import { sideHashParts, startTimeline } from '../side';
import { TimelineView } from '../TimelineView';
import { goalHashParts, openedGoal, openGoal, startGoal } from './open';

const next = goalRows();
type Written = Parameters<typeof yearGoal>[2];
const goal = (kind: YearGoalKind, name: string, over: Partial<YearGoalRow> = {}, written: Written = []) =>
  yearGoal(kind, { name, ...over }, written, next);
const days = (n: number) => Array.from({ length: n }, (_, i) => `2027-0${1 + Math.floor(i / 28)}-${String((i % 28) + 1).padStart(2, '0')}`); // prettier-ignore

beforeEach(() => {
  closeNotice();
  startGoal({ view: 'today' });
  history.replaceState(null, '', '#timeline&side=goals');
  Element.prototype.scrollBy = vi.fn();
  window.scrollBy = vi.fn();
  fakeToday('2027-07-17');
  window.matchMedia = vi.fn((query: string) => ({ matches: /min-width|pointer: fine/.test(query) }) as MediaQueryList);
  registerNav({
    showView: () => {},
    saveHash: () => history.replaceState(null, '', hashFor('timeline', [...sideHashParts(), ...goalHashParts()])),
    openView: () => 'timeline',
  });
  startTimeline({ view: 'timeline', side: 'goals' });
  seedStore({
    yearGoals: [
      goal('sum', 'Save up', { target: 5000, unit: '€', why: 'Three quiet months.' }, [['2027-02-01', 250], ['2027-03-01', 2000], ['2027-06-18', -100]]), // prettier-ignore
      goal('sum', 'Read 24 books', { target: 24, unit: 'books' }, days(12).map((d) => [d, 1])), // prettier-ignore
      goal('value', 'Weigh 75 kg', { target: 75, start_value: 82, direction: 'down', counts: 'end', unit: 'kg' }, [['2027-07-10', 78]]), // prettier-ignore
      goal('checklist', 'See places', {}, [['Oslo', null], ['Faro', '2027-06-02'], ['Braga', null], ['Cork', '2027-02-08'], ['Aveiro', null]]), // prettier-ignore
      goal('checklist', 'Paint the house', { last_day: '2027-06-30' }, [
        ['Hall', null],
        ['Study', '2027-06-02'],
      ]),
      goal('once', 'Run a marathon', { done_on: '2027-07-07', done_words: 'I ran a marathon' }),
      goal('sum', 'Swim', { target: 40, unit: 'km', abandoned_on: '2027-03-01' }, [['2027-02-01', 3]]),
    ],
  });
});

const show = () =>
  render(
    <StrictMode>
      <TimelineView open />
      <NoticeBar />
    </StrictMode>,
  );
const press = async (button: HTMLElement) => act(async () => void fireEvent.click(button));
const type = (field: HTMLElement, value: string) =>
  act(async () => void fireEvent.change(field, { target: { value } }));
const opener = (name: string) => screen.getByRole('button', { name });
const sheet = () => screen.queryByRole('dialog');
const inSheet = () => within(sheet()!);
async function open(name: string) {
  if (name === 'Swim') await press(screen.getByRole('button', { name: /Abandoned/ }));
  await press(opener(name));
}
const text = (selector: string) => [...sheet()!.querySelectorAll(selector)].map((e) => e.textContent!.trim());
const messages = () => [...document.querySelectorAll('.noticebar-box')].map((e) => e.textContent!);
const rows = () => text('.goal-entry');
const entries = (name: string) => yearGoals().find((g) => g.goal.name === name)!.entries;
const items = (name: string) => yearGoals().find((g) => g.goal.name === name)!.items;

test('a press on a goal opens it: all of it from the top, in the address, and the ✕ gives the focus back', async () => {
  show();
  opener('Save up').focus();
  await open('Save up');
  expect(inSheet().getByRole('heading', { name: 'Save up', level: 2 })).toBeTruthy();
  expect(text('.goal-number')).toEqual(['2,150 € of 5,000 € · 43%']);
  expect(text('.goal-state + .hint')).toEqual(['5 and a half months to go. With 520 € a month you get there.']);
  expect(text('.goal-foot > p')).toEqual(['Until 31 Dec']);
  expect(inSheet().getByRole('button', { name: 'Add: Save up' }).getAttribute('aria-expanded')).toBe('false');
  expect(text('.goal-why')).toEqual(['Three quiet months.']);
  expect(inSheet().getByRole('img').getAttribute('aria-label')).toBe('February 2027: +250 €. March 2027: +2,000 €. June 2027: −100 €'); // prettier-ignore
  expect(rows()).toEqual(['18 Jun−100 €', '1 Mar+2,000 €', '1 Feb+250 €']);
  const { id } = yearGoals()[0]!.goal;
  expect(readHash(location.hash)).toMatchObject({ view: 'timeline', side: 'goals', goal: id });

  await press(inSheet().getByRole('button', { name: 'Close' }));
  expect([sheet(), openedGoal()]).toEqual([null, null]);
  expect(document.activeElement).toBe(opener('Save up'));
});

test('its button opens the box under it, closed at first; what is saved is said in the sheet, once', async () => {
  show();
  await open('Save up');
  await press(inSheet().getByRole('button', { name: 'Add: Save up' }));
  // One box, in the sheet, and none in the card behind it.
  expect(document.querySelectorAll('.goal-box')).toHaveLength(1);
  const number = inSheet().getByRole('textbox', { name: 'Save up' });
  expect(document.activeElement).toBe(number);
  await type(number, '200');
  await press(inSheet().getByRole('button', { name: /^Done/ }));
  await waitFor(() => expect(text('.goal-number')).toEqual(['2,350 € of 5,000 € · 47%']));
  expect(messages()).toHaveLength(1);
  expect(inSheet().getByText('2,350 € of 5,000 €')).toBeTruthy();
  expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Add: Save up' }));
  // Escape closes the box, and then the goal, which takes the message back to the page.
  await press(inSheet().getByRole('button', { name: 'Add: Save up' }));
  await act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' }));
  expect([document.querySelector('.goal-box'), !!sheet()]).toEqual([null, true]);
  await act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' }));
  expect(sheet()).toBeNull();
  expect(messages()).toHaveLength(1);
});

test('what was written opens in place to change it or delete it, with Undo', async () => {
  show();
  await open('Save up');
  await press(inSheet().getByRole('button', { name: '18 Jun, −100 €, change it' }));
  expect(inSheet().getByRole('button', { name: 'Take away' }).getAttribute('aria-pressed')).toBe('true');
  await type(inSheet().getByRole('textbox', { name: 'Save up' }), '150');
  await press(inSheet().getByRole('button', { name: 'Note' }));
  await type(inSheet().getByRole('textbox', { name: 'Note for Save up' }), 'The bike');
  await press(inSheet().getByRole('button', { name: /^Done/ }));
  await waitFor(() => expect(rows()[0]).toBe('18 JunThe bike−150 €'));
  expect(document.activeElement).toBe(inSheet().getByRole('button', { name: '18 Jun, The bike, −150 €, change it' }));

  await press(document.activeElement as HTMLElement);
  await press(inSheet().getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(rows()).toHaveLength(2));
  expect(document.activeElement).toBe(inSheet().getByRole('list', { name: 'What you wrote' }));
  await press(inSheet().getByRole('button', { name: 'Undo what was written last in Save up' }));
  await waitFor(() => expect(rows()).toHaveLength(3));
  expect(entries('Save up').find((e) => e.note === 'The bike')).toMatchObject({ amount: -150, deleted_at: null });
});

test('a long one starts with the last ten, and “See all” is a second page with its way back', async () => {
  show();
  await open('Read 24 books');
  expect(rows()).toHaveLength(10);
  await press(inSheet().getByRole('button', { name: 'See all · 12' }));
  expect(rows()).toHaveLength(12);
  expect(inSheet().getByRole('heading', { name: 'What you wrote' })).toBeTruthy();
  // What is typed in an old one and left comes back where it was, wherever the user is.
  await press(inSheet().getByRole('button', { name: '1 Jan, +1, change it' }));
  await type(inSheet().getByRole('textbox', { name: 'Read 24 books' }), '3');
  await press(inSheet().getByRole('button', { name: 'Back' }));
  expect([rows().length, document.querySelector('.goal-box')]).toEqual([10, null]);
  await press(inSheet().getByRole('button', { name: 'Close' }));
  await press(screen.getByRole('button', { name: /^Recover/ }));
  await waitFor(() => expect(inSheet().getByRole<HTMLInputElement>('textbox', { name: 'Read 24 books' }).value).toBe('3')); // prettier-ignore
  expect(rows()).toHaveLength(12);
});

test('a checklist has its two parts, and what is pressed stays in its place until the goal is closed', async () => {
  show();
  await open('See places');
  const names = () => text('.goal-itemwords > span:first-child');
  const heads = () => text('.goal-part.is-togo h3, .goal-part.is-done h3');
  expect(heads()).toEqual(['To go 3', 'Done 2']);
  expect(names()).toEqual(['Aveiro', 'Braga', 'Oslo', 'Cork', 'Faro']);
  const tick = (name: RegExp) => inSheet().getByRole('checkbox', { name });
  await press(tick(/Braga/));
  await waitFor(() => expect(heads()).toEqual(['To go 2', 'Done 3']));
  expect([names(), tick(/Braga/).getAttribute('aria-checked')]).toEqual([['Aveiro', 'Braga', 'Oslo', 'Cork', 'Faro'], 'true']); // prettier-ignore
  await press(tick(/Cork/));
  await waitFor(() => expect(tick(/Cork/).getAttribute('aria-checked')).toBe('false'));
  expect(names()).toEqual(['Aveiro', 'Braga', 'Oslo', 'Cork', 'Faro']);

  // The pen of one that is done opens its day and its note right there.
  expect(inSheet().queryByRole('button', { name: /^Oslo: change/ })).toBeNull();
  await press(inSheet().getByRole('button', { name: 'Faro: change its day and its note' }));
  await press(inSheet().getByRole('button', { name: 'Note' }));
  await type(inSheet().getByRole('textbox', { name: 'Note for Faro' }), 'With Ana');
  await press(inSheet().getByRole('button', { name: 'Done: Faro' }));
  await waitFor(() => expect(items('See places').find((i) => i.name === 'Faro')!.note).toBe('With Ana'));
  expect(document.activeElement).toBe(inSheet().getByRole('button', { name: 'Faro: change its day and its note' }));

  await press(inSheet().getByRole('button', { name: 'Close' }));
  await press(screen.getByRole('button', { name: 'See what’s done · 2: See places' }));
  expect(names()).toEqual(['Aveiro', 'Cork', 'Oslo', 'Braga', 'Faro']);
  // Already on what is done.
  expect(document.activeElement).toBe(inSheet().getByRole('heading', { name: 'Done 2' }));
});

test('out of time, a press on an item asks its day first, the last one of the term', async () => {
  show();
  await open('Paint the house');
  expect(inSheet().queryByRole('checkbox', { name: /Hall/ })).toBeNull();
  await press(inSheet().getByRole('button', { name: 'Hall' }));
  expect(items('Paint the house').find((i) => i.name === 'Hall')!.done_on).toBeNull();
  await press(inSheet().getByRole('button', { name: '30 June, when you did it' }));
  await press(within(screen.getByRole('dialog', { name: 'When you did it' })).getByRole('button', { name: /29 June/ }));
  await press(inSheet().getByRole('button', { name: 'Done: Hall' }));
  await waitFor(() => expect(items('Paint the house').find((i) => i.name === 'Hall')!.done_on).toBe('2027-06-29'));
});

test('“I did it” is a row to change; nothing can be written in an abandoned goal', async () => {
  show();
  await open('Run a marathon');
  expect(rows()).toEqual(['7 JulI ran a marathon']);
  await press(inSheet().getByRole('button', { name: '7 Jul, I ran a marathon, change it' }));
  await type(inSheet().getByRole('textbox', { name: /Timeline/ }), 'At last');
  await press(inSheet().getByRole('button', { name: 'Done: Run a marathon' }));
  await waitFor(() => expect(rows()).toEqual(['7 JulAt last']));
  await press(inSheet().getByRole('button', { name: 'Close the message' }));
  await press(inSheet().getByRole('button', { name: 'Close' }));
  await open('Swim');
  expect(rows()).toEqual(['1 Feb+3']);
  expect(inSheet().getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close', 'Take it up again', 'Delete…', 'Options for Swim']); // prettier-ignore
});

test('an address opens its goal, and one that isn’t there any more is Timeline’s', async () => {
  const [first, second] = yearGoals();
  startGoal({ view: 'timeline', side: 'goals', goal: second!.goal.id });
  show();
  expect(inSheet().getByRole('heading', { name: 'Read 24 books', level: 2 })).toBeTruthy();
  // Another one takes its place, with no step more to go back through.
  const steps = history.length;
  await act(async () => openGoal(first!.goal.id));
  expect(inSheet().getByRole('heading', { name: 'Save up', level: 2 })).toBeTruthy();
  expect(history.length).toBe(steps);
  await act(async () => startGoal({ view: 'timeline', side: 'goals', goal: 'gone' }));
  expect([sheet(), openedGoal()]).toEqual([null, null]);
  saveHash();
  expect(location.hash).toBe('#timeline&side=goals');
});
