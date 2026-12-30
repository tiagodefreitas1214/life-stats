// @vitest-environment jsdom
// What can be done with a goal besides writing in it, by pressing: its menu in each group, the card that edits it, with what is
// refused at its field, its History with Undo, and abandoning, taking up and deleting, each with its Undo; more time, doing it
// again, "Yes, I did", and the way to its event.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { events, repository, setEvents, yearGoals } from '../../../data';
import type { YearGoalKind, YearGoalRow } from '../../../model/types';
import { registerNav, saveHash } from '../../../nav';
import { Questions } from '../../../parts/QuestionSheet';
import { hashFor } from '../../../shell/hash';
import { NoticeBar } from '../../../shell/NoticeBar';
import { closeNotice } from '../../../shell/notice';
import { fakeToday } from '../../../testing/clock';
import { seedStore } from '../../../testing/fixtures';
import { focused, offered, pick } from '../../../testing/menus';
import { goalRows, yearGoal } from '../../../testing/yearGoals';
import { sideHashParts, startTimeline } from '../../side';
import { TimelineView } from '../../TimelineView';
import { goalHashParts, openedGoal, openGoal, startGoal } from '../open';

const next = goalRows();
type Written = Parameters<typeof yearGoal>[2];
const goal = (kind: YearGoalKind, name: string, over: Partial<YearGoalRow> = {}, written: Written = []) =>
  yearGoal(kind, { name, ...over }, written, next);

beforeEach(async () => {
  closeNotice();
  startGoal({ view: 'today' });
  history.replaceState(null, '', '#timeline&side=goals');
  Element.prototype.scrollBy = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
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
      goal('sum', 'Read books', { target: 24, unit: 'books', reminders: 'half' }, [['2027-02-01', 7]]),
      goal('checklist', 'See places', {}, [['Oslo', null], ['Faro', '2027-06-02'], ['Braga', null]]), // prettier-ignore
      goal('sum', 'Paint', { target: 10, last_day: '2027-06-30' }, [['2027-03-01', 8]]),
      goal('sum', 'Run', { target: 300, unit: 'km' }, [['2027-05-01', 340]]),
      goal('sum', 'Swim', { target: 40, unit: 'km', abandoned_on: '2027-03-01' }, [['2027-02-01', 3]]),
    ],
  });
  await repository().settleYearGoals();
  setEvents(await repository().listEvents());
});

const show = () =>
  render(
    <StrictMode>
      <TimelineView open />
      <NoticeBar />
      <Questions />
    </StrictMode>,
  );
const press = async (button: HTMLElement) => act(async () => void fireEvent.click(button));
const type = (field: HTMLElement, value: string) =>
  act(async () => void fireEvent.change(field, { target: { value } }));
const menu = (name: string) => 'Options for ' + name;
const find = (name: string) => yearGoals().find((g) => g.goal.name === name);
const dialog = () => screen.getByRole('dialog');
const card = () => within(dialog());
/** A line of the card, by its name. */
const line = (name: string) => card().getByRole('button', { name: new RegExp('^' + name + ' ') });
const lines = () => [...dialog().querySelectorAll('.openrow-words')].map((e) => e.textContent!.replace(/\s+/g, ' '));
const back = () => press(card().getByRole('button', { name: 'Back' }));
const save = () => card().getByRole<HTMLButtonElement>('button', { name: /^Save/ });
const messages = () => [...document.querySelectorAll('.noticebar-box')].map((e) => e.textContent!);
const undo = () => press(document.querySelector<HTMLElement>('.noticebar-box button')!);
const question = () => screen.getByRole('alertdialog');
const abandoned = () => press(screen.getByRole('button', { name: /Abandoned/ }));

test('each goal’s menu has what can be done with it', async () => {
  show();
  await abandoned();
  expect(offered(menu('Read books'))).toEqual(['Edit', 'History', 'Abandon']);
  expect(offered(menu('Paint'))).toEqual(['Edit', 'Give it more time', 'Do it again', 'History', 'Abandon']);
  expect(offered(menu('Run'))).toEqual(['See it on the Timeline', 'Do it again', 'Edit', 'History', 'Delete…']);
  expect(offered(menu('Swim'))).toEqual(['Take it up again', 'History', 'Delete…']);
});

test('the card that edits says what the goal is now, and saves all that changed at once', async () => {
  show();
  await pick(menu('Read books'), 'Edit');
  await waitFor(dialog);
  expect(dialog().getAttribute('aria-labelledby')).toBe('ed-title');
  expect(lines()).toEqual([
    'Name Read books',
    'Number 24 books · 7 so far, 8 at least',
    'Dates 1 Jan to 31 Dec 2027',
    'Reminders Half: 3 July',
    'Tag, icon and colour No tag · no icon',
    'Why Nothing written',
    'Timeline It goes to the Timeline when you reach it',
    'How it is measured Add up to a number. It doesn’t change.',
  ]);
  expect(save().disabled).toBe(true);

  await press(line('Number'));
  await type(card().getByRole('textbox', { name: 'Number' }), '7');
  await back();
  expect(line('Number').textContent).toContain('This is already done');
  await press(save());
  // What is wrong opens, with the focus on it.
  await waitFor(() => expect(document.activeElement).toBe(card().getByRole('textbox', { name: 'Number' })));
  await type(card().getByRole('textbox', { name: 'Number' }), '30');
  await back();
  await waitFor(() => expect(document.activeElement).toBe(line('Number')));
  await press(line('Name'));
  await type(card().getByRole('textbox', { name: 'Name' }), 'Read more books');
  await back();
  expect(lines().slice(0, 2)).toEqual(['Name it was Read books → and will be Read more books', 'Number it was 24 books → and will be 30 books']); // prettier-ignore
  expect(save().textContent).toBe('Save 2 changes');
  await press(save());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(find('Read more books')!.goal.target).toBe(30);
  const { id } = find('Read more books')!.goal;
  await waitFor(() => expect(document.activeElement!.id).toBe('goal-' + id));
  expect((await repository().getYearGoalHistory(id)).map((c) => c.kind)).toEqual(['edit']);
});

test('closing it with something changed asks first, and so does going on to the History', async () => {
  show();
  await pick(menu('Read books'), 'Edit');
  await waitFor(dialog);
  await press(line('Why'));
  await type(card().getByRole('textbox', { name: /^Why/ }), 'To rest');
  await back();
  await press(card().getByRole('button', { name: 'Discard' }));
  expect(within(question()).getByText('Discard what you typed?')).toBeTruthy();
  await press(within(question()).getByRole('button', { name: 'Keep editing' }));
  await press(card().getByRole('button', { name: 'History' }));
  await press(within(question()).getByRole('button', { name: 'Discard and open History' }));
  await waitFor(() => expect(card().getByRole('heading', { name: 'History' })).toBeTruthy());
  expect(find('Read books')!.goal.why).toBe('');
});

test('a list is edited by its items: a new one, and one that is done has no way out of it', async () => {
  show();
  await pick(menu('See places'), 'Edit');
  await waitFor(dialog);
  expect(line('Items').textContent).toContain('3 items · 1 done');
  await press(line('Items'));
  expect(card().queryByRole('button', { name: 'Take out Faro' })).toBeNull();
  expect(card().getByRole('button', { name: 'Take out Oslo' })).toBeTruthy();
  await press(card().getByRole('button', { name: 'Add another' }));
  await type(card().getByRole('textbox', { name: 'Item 4' }), 'Cork');
  await back();
  expect(line('Items').textContent).toContain('3 items → and will be 4 items: Cork');
  await press(save());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(
    find('See places')!
      .items.map((i) => i.name)
      .sort(),
  ).toEqual(['Braga', 'Cork', 'Faro', 'Oslo']);
});

test('a reached goal keeps its number and its days, and its unit can be written another way', async () => {
  show();
  await pick(menu('Run'), 'Edit');
  await waitFor(dialog);
  expect(card().queryByRole('button', { name: /^Dates/ })).toBeNull();
  expect(lines()).toContain('Dates 1 Jan to 31 Dec 2027');
  expect(card().getByText('A reached goal keeps its number and its days.')).toBeTruthy();
  await press(line('Number'));
  expect(card().queryByRole('textbox', { name: 'Number' })).toBeNull();
  await type(card().getByRole('textbox', { name: 'Unit' }), 'kilometres');
  await back();
  await press(save());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(find('Run')!.goal.unit).toBe('kilometres');
});

test('a new last day “until I reach it” leaves it with no reminders, and says so in their line', async () => {
  show();
  await pick(menu('Read books'), 'Edit');
  await waitFor(dialog);
  await press(line('Dates'));
  await press(card().getByRole('button', { name: 'Until I reach it' }));
  await back();
  expect(lines()).toContain('Reminders it was Half → and will be No');
  expect(card().queryByRole('button', { name: /^Reminders/ })).toBeNull();
});

test('one changed so that the filter would hide it brings every goal back', async () => {
  show();
  await press(screen.getByRole('button', { name: 'Search goals' }));
  await type(screen.getByRole('searchbox'), 'read');
  await pick(menu('Read books'), 'Edit');
  await waitFor(dialog);
  await press(line('Name'));
  await type(card().getByRole('textbox', { name: 'Name' }), 'Novels');
  await back();
  await press(save());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Novels' })).toBeTruthy());
  expect(screen.queryByRole('searchbox')).toBeNull();
});

test('its History says each change, and an Undo what it will do or why it can’t', async () => {
  const { id } = find('Read books')!.goal;
  const { goal: row } = find('Read books')!;
  const { name, why, icon, color, kind, first_day, last_day, reminders, on_timeline, start_value, target, direction, counts, unit, decimals, time_format } = row; // prettier-ignore
  const draft = { goal: { name, why, icon, color, kind, first_day, last_day, reminders, on_timeline, start_value, target, direction, counts, unit, decimals, time_format }, tag: null, items: [] }; // prettier-ignore
  await repository().editYearGoal(id, { ...draft, goal: { ...draft.goal, target: 30 } });
  await repository().editYearGoal(id, { ...draft, goal: { ...draft.goal, target: 40, unit: 'novels' } });
  show();
  await pick(menu('Read books'), 'History');
  await waitFor(dialog);
  const entries = () => [...dialog().querySelectorAll('.hist > li')].map((e) => e.querySelector('b')!.textContent);
  expect(entries()).toEqual(['2 changes', 'Number']);
  expect(dialog().querySelector('.hist-fields')!.textContent).toBe('Number: it was 30 books → and became 40 novelsUnit: it was books → and became novels'); // prettier-ignore
  const undos = () => card().getAllByRole('button', { name: /^Undo the change/ });
  // The first can't be undone while a later one changed the same.
  await press(undos()[1]!);
  await waitFor(() => expect(card().getByRole('alert').textContent).toContain('A later change'));
  expect(card().queryByRole('button', { name: 'Undo' })).toBeNull();
  await press(card().getByRole('button', { name: 'Cancel' }));
  await press(undos()[0]!);
  await waitFor(() => expect(card().getByRole('button', { name: 'Undo' })).toBeTruthy());
  await press(card().getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(entries()).toHaveLength(3));
  expect(card().getByRole('status').textContent).toMatch(/^Undone/);
  expect([find('Read books')!.goal.target, find('Read books')!.goal.unit]).toEqual([30, 'books']);
});

test('abandoned at once, with Undo in reach, and taken up again', async () => {
  show();
  await pick(menu('Read books'), 'Abandon');
  await waitFor(() => expect(messages()).toEqual([expect.stringContaining('You have abandoned Read books')]));
  await focused('Undo: Read books as it was');
  expect(find('Read books')!.goal.abandoned_on).toBe('2027-07-17');
  await undo();
  await waitFor(() => expect(messages()[0]).toContain('You have taken up Read books again.'));
  expect(find('Read books')!.goal.abandoned_on).toBeNull();
  await abandoned();
  await pick(menu('Swim'), 'Take it up again');
  await waitFor(() => expect(messages()[0]).toContain('You have taken up Swim again.'));
  expect(screen.getByRole('button', { name: 'Add 1: Swim' })).toBeTruthy();
});

test('one taken up when its last day is over says so', async () => {
  show();
  await pick(menu('Paint'), 'Abandon');
  await waitFor(() => expect(find('Paint')!.goal.abandoned_on).toBe('2027-07-17'));
  await undo();
  await waitFor(() => expect(messages()[0]).toContain('Its last day is over.'));
});

test('a delete asks once and says that its event stays, and Undo brings the goal back', async () => {
  expect(events.map((e) => e.title)).toEqual(['Run']);
  show();
  await pick(menu('Run'), 'Delete…');
  await waitFor(question);
  expect(question().textContent).toContain('For 7 days you can restore it');
  expect(question().textContent).toContain('Its event stays on your Timeline.');
  await press(within(question()).getByRole('button', { name: 'Cancel' }));
  expect(find('Run')).toBeTruthy();
  await pick(menu('Run'), 'Delete…');
  await press(within(await waitFor(question)).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(find('Run')).toBeUndefined());
  expect(messages()[0]).toContain('erased for good on');
  expect(events.map((e) => e.title)).toEqual(['Run']);
  await undo();
  await waitFor(() => expect(find('Run')).toBeTruthy());
  expect(messages()[0]).toContain('Run is back');
});

test('open, a goal has Edit beside its menu: it closes first, and what is done at once leaves it open', async () => {
  show();
  const { id } = find('Read books')!.goal;
  await act(async () => openGoal(id));
  await press(card().getByRole('button', { name: 'Edit' }));
  await waitFor(() => expect(card().getByText('How it is measured')).toBeTruthy());
  expect(openedGoal()).toBeNull();
  expect(location.hash).toBe('#timeline&side=goals');
  await press(card().getByRole('button', { name: 'Discard' }));
  await waitFor(() => expect(document.activeElement!.id).toBe('goal-' + id));

  await act(async () => openGoal(id));
  await press(card().getByRole('button', { name: menu('Read books') }));
  await press([...document.querySelectorAll<HTMLElement>('.menu-items button')].at(-1)!);
  await waitFor(() => expect(card().getByRole('button', { name: 'Take it up again' })).toBeTruthy());
  expect(card().getByRole('button', { name: 'Delete…' })).toBeTruthy();
  expect(openedGoal()).toBe(id);
  await press(card().getByRole('button', { name: 'Delete…' }));
  await press(within(await waitFor(question)).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(openedGoal()).toBeNull());
  saveHash();
});

// ------------------------------------------------------------ out of time, and after the end

test('out of time, it is given more time from its line, with Undo', async () => {
  show();
  await press(screen.getByRole('button', { name: 'Give it more time: Paint' }));
  await waitFor(dialog);
  expect(dialog().textContent).toContain('Paint · you keep the 8');
  const day = () => card().getByRole<HTMLInputElement>('textbox', { name: 'New last day' });
  expect(day().value).toBe('16 Aug 2027');
  await press(card().getByRole('button', { name: '3 more months' }));
  expect(day().value).toBe('16 Oct 2027');
  // A day already over is refused at its field.
  await type(day(), '30 June 2027');
  await act(async () => void fireEvent.blur(day()));
  expect(card().getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(true);
  await press(card().getByRole('button', { name: 'End of the year' }));
  await act(async () => void fireEvent.submit(dialog().querySelector('form')!));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(find('Paint')!.goal.last_day).toBe('2027-12-31');
  expect(messages()[0]).toContain('Paint has until 31 December.');
  expect(screen.getByRole('button', { name: 'Add 1: Paint' })).toBeTruthy();
  await undo();
  await waitFor(() => expect(messages()[0]).toContain('Paint is out of time again.'));
  expect(find('Paint')!.goal.last_day).toBe('2027-06-30');
  expect(screen.getByRole('button', { name: 'Give it more time: Paint' })).toBeTruthy();
});

test('done again: another goal like it, with another number, and the one before stays; Undo takes it out', async () => {
  show();
  await pick(menu('Run'), 'Do it again');
  await waitFor(dialog);
  await press(card().getByRole('button', { name: 'Make goal' }));
  expect(card().getByText('Choose a last day, or “Until I reach it”.')).toBeTruthy();
  await press(card().getByRole('button', { name: 'End of 2027' }));
  await type(card().getByRole('textbox', { name: /^Number/ }), '400');
  await press(card().getByRole('button', { name: 'Make goal' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const runs = () => yearGoals().filter((g) => g.goal.name === 'Run');
  expect(runs().map((g) => [g.goal.target, g.goal.first_day, g.goal.last_day, g.entries.length])).toEqual([
    [300, '2027-01-01', '2027-12-31', 1],
    [400, '2027-07-17', '2027-12-31', 0],
  ]);
  await waitFor(() => expect(document.activeElement!.id).toBe('goal-' + runs()[1]!.goal.id));
  await undo();
  await waitFor(() => expect(runs()).toHaveLength(1));
});

test('done again, closing it with something changed asks first', async () => {
  show();
  await press(screen.getByRole('button', { name: 'Do it again: Paint' }));
  await waitFor(dialog);
  await press(card().getByRole('button', { name: 'End of 2027' }));
  await press(card().getByRole('button', { name: 'Cancel' }));
  await press(within(await waitFor(question)).getByRole('button', { name: 'Discard' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(yearGoals().filter((g) => g.goal.name === 'Paint')).toHaveLength(1);
});

test('one of yes or no that is out of time asks whether it was done, and “Yes, I did” opens it to say the day', async () => {
  const cook = goal('once', 'Learn to cook', { last_day: '2027-06-30' });
  seedStore({ yearGoals: [cook] });
  show();
  expect(screen.getByText('Ended on 30 June. Did you do it?')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Give it more time: Learn to cook' })).toBeTruthy();
  await press(screen.getByRole('button', { name: 'Yes, I did: Learn to cook' }));
  await waitFor(() => expect(dialog().querySelector('.goal-box')).toBeTruthy());
  expect(openedGoal()).toBe(cook.goal.id);
  await press(card().getByRole('button', { name: 'I did it!: Learn to cook' }));
  await waitFor(() => expect(find('Learn to cook')!.goal.done_on).toBe('2027-06-30'));
});

test('a reached goal goes to its event, even one that the search hides', async () => {
  show();
  // The other side has its own search, which hides it.
  await press(screen.getByRole('radio', { name: 'Events' }));
  await press(screen.getByRole('button', { name: 'Search events' }));
  await type(screen.getByRole('searchbox'), 'nothing like it');
  expect(document.querySelector('.event')).toBeNull();
  await press(screen.getByRole('radio', { name: 'Goals' }));
  await pick(menu('Run'), 'See it on the Timeline');
  await waitFor(() => expect(document.querySelector('.event')?.textContent).toContain('Run'));
  await focused('Options for Run');
  expect(location.hash).toBe('#timeline');
});
