// @vitest-environment jsdom
// Making a goal as the user meets it, from the button of Timeline to its card there: the four steps, an idea, each way of
// measuring by pressing, the days and the reminders, the card to try, every tag, what is missing at its field, and closing.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { events, setYearGoals, yearGoals } from '../../../data';
import { setLanguage } from '../../../i18n';
import { registerNav } from '../../../nav';
import type { MemoryRepository } from '../../../repository/memory';
import type { YearGoal } from '../../../repository/types';
import { yearGoalDraftOf } from '../../../repository/yearGoals';
import { NoticeBar } from '../../../shell/NoticeBar';
import { closeNotice } from '../../../shell/notice';
import { fakeToday } from '../../../testing/clock';
import { typeDate } from '../../../testing/dates';
import { memoryRepository, seedStore } from '../../../testing/fixtures';
import { nextFrame } from '../../../testing/menus';
import { answering } from '../../../testing/questions';
import { yearGoal } from '../../../testing/yearGoals';
import { startTimeline } from '../../side';
import { TimelineView } from '../../TimelineView';
import { timelineUnsaved } from '../../unsaved';

let repo: MemoryRepository;
let asked: ReturnType<typeof answering>;

beforeEach(async () => {
  act(() => closeNotice());
  fakeToday('2026-12-26');
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollBy = vi.fn();
  window.matchMedia = vi.fn((query: string) => ({ matches: /min-width|pointer: fine/.test(query) }) as MediaQueryList);
  registerNav({ showView: () => {}, saveHash: () => {} });
  startTimeline({ view: 'timeline', side: 'goals' });
  repo = memoryRepository();
  seedStore({ repository: repo });
  asked = answering();
});

/** Goals there are before a new one is made. */
async function having(...goals: YearGoal[]) {
  for (const goal of goals) await repo.createYearGoal(yearGoalDraftOf(goal));
  setYearGoals(await repo.getYearGoals());
}
const show = () =>
  render(
    <StrictMode>
      <TimelineView open />
      <NoticeBar />
    </StrictMode>,
  );
const start = async (name = 'Create my first goal') => {
  show();
  await act(async () => void fireEvent.click(screen.getByRole('button', { name })));
};
const sheet = () => screen.getByRole('dialog');
const inSheet = () => within(sheet());
const press = async (name: string | RegExp, inside = inSheet()) =>
  act(async () => void fireEvent.click(inside.getByRole('button', { name })));
const pick = async (name: string | RegExp) => act(async () => void fireEvent.click(inSheet().getByRole('radio', { name }))); // prettier-ignore
const box = (name: string | RegExp) => inSheet().getByRole<HTMLInputElement>('textbox', { name });
const type = async (name: string | RegExp, value: string) =>
  act(async () => void fireEvent.change(box(name), { target: { value } }));
const next = () => press('Next');
const heading = () => inSheet().getByRole('heading', { level: 2 }).textContent;
/** What is said at the fields of the step on screen. */
const problems = () => [...sheet().querySelectorAll('.ed-problem, .field-problem')].map((e) => e.textContent);
const made = () => yearGoals().at(-1)!;
const message = () => document.querySelector('.noticebar')?.textContent ?? '';
const tried = () => document.querySelector<HTMLElement>('.mk-try')!;
const make = async () => {
  await press('Make goal');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};

test('a sum from its name to its card on the page, in the four steps', async () => {
  await start();
  expect(heading()).toBe('What do you want to achieve?');
  expect(document.activeElement).toBe(box('What do you want to achieve?'));
  await type('What do you want to achieve?', 'Read 12 books');
  await press('Work');
  await next();
  expect(heading()).toBe('How will you know you got there?');
  await pick(/^Add up to a number/);
  await type('Number', '12');
  await type('Unit', 'books');
  await next();
  expect(heading()).toBe('When does it end?');
  expect(inSheet().getByText('Starts today')).toBeTruthy();
  await press('End of 2027');
  expect(inSheet().getByText(/^To get there:/).textContent).toBe('To get there: 1 a month');
  await pick(/^Quarters/);
  expect(inSheet().getByRole('list', { name: 'The days it reminds you' }).querySelectorAll('li')).toHaveLength(5);
  await next();
  expect(heading()).toBe('This is how it will look');
  expect(within(tried()).getByRole('heading', { name: 'Read 12 books' })).toBeTruthy();
  await make();
  expect(made()).toMatchObject({
    tag: 'work',
    entries: [],
    goal: {
      name: 'Read 12 books',
      kind: 'sum',
      target: 12,
      unit: 'books',
      icon: 'book-open',
      first_day: '2026-12-26',
      last_day: '2027-12-31',
      reminders: 'quarters',
      on_timeline: 1,
    },
  });
  expect(screen.getByRole('heading', { name: 'Read 12 books', level: 4 })).toBeTruthy();
  expect(message()).toContain('Read 12 books is one of your goals now.');
});

test('an idea fills in what it knows and goes on, and what is measured another way starts with nothing said about it', async () => {
  await start();
  await press(/^Reach a weight/);
  expect(heading()).toBe('How will you know you got there?');
  expect(inSheet().getByRole<HTMLInputElement>('radio', { name: /^Reach a value/ }).checked).toBe(true);
  await next();
  expect(problems()).toHaveLength(2); // both numbers are missing
  // On the next frame, once what is wrong is drawn.
  await waitFor(() => expect(document.activeElement).toBe(box('Now')));
  await pick(/^An average/);
  expect(problems()).toEqual([]);
  await pick(/^Reach a value/);
  await type('Now', '82');
  await type('Wanted', '75');
  await type('Unit', 'kg');
  await next();
  // It is decided on its last day, so there is no "until I reach it".
  expect(inSheet().queryByRole('button', { name: 'Until I reach it' })).toBeNull();
  await press('In 6 months');
  await next();
  // One already tried, to see how it moves: what is pressed stays in the example.
  await press('Write: Reach a weight', within(tried()));
  expect(tried().querySelector('.goal-box')).not.toBeNull();
  await make();
  expect(made()).toMatchObject({
    tag: 'body',
    entries: [],
    goal: { name: 'Reach a weight', kind: 'value', start_value: 82, target: 75, direction: 'down', icon: 'weight' },
  });
  expect(made().goal.last_day).toBe('2027-06-25');
});

test('a value to be reached once can go on until it is, and is asked which way is good only with no start', async () => {
  await start();
  await type('What do you want to achieve?', 'Run 5 km faster');
  await next();
  await pick(/^Reach a value/);
  await pick(/^Reach it once/);
  await type('Wanted', '24:30');
  // A time typed is a time, and it has no unit.
  expect(inSheet().queryByRole('textbox', { name: 'Unit' })).toBeNull();
  await next();
  expect(problems()).toEqual(['Say which way is good: up or down.']);
  await pick('Down');
  await next();
  await press('Until I reach it');
  // With no last day there is nothing to remind.
  expect(inSheet().queryByRole('heading', { name: 'Shall we remind you?' })).toBeNull();
  await next();
  await make();
  expect(made().goal).toMatchObject({
    kind: 'value',
    counts: 'any',
    direction: 'down',
    start_value: null,
    target: 1470,
    time_format: 'ms',
    last_day: null,
  });
});

test('a list is written with Enter, pasted at once, and asks for all or only some of it', async () => {
  await start();
  await press(/^Visit places/);
  const items = () => inSheet().getAllByRole<HTMLInputElement>('textbox', { name: /^Item / });
  const enter = (at: number) => act(async () => void fireEvent.keyDown(items()[at]!, { key: 'Enter' }));
  await type('Item 1', 'Rome');
  await enter(0);
  expect(document.activeElement).toBe(box('Item 2'));
  // Enter on one with nothing in it makes no more of them.
  await enter(1);
  expect(items()).toHaveLength(2);
  await act(async () => void fireEvent.paste(items()[1]!, { clipboardData: { getData: () => '- Oslo\n- Fès\n- Kyoto' } })); // prettier-ignore
  expect(items().map((i) => i.value)).toEqual(['Rome', 'Oslo', 'Fès', 'Kyoto']);
  await press('Take out Rome');
  expect(items().map((i) => i.value)).toEqual(['Oslo', 'Fès', 'Kyoto']);
  expect(document.activeElement).toBe(items()[0]);
  await pick('Only some');
  expect(inSheet().getByText('of 3')).toBeTruthy();
  await type('How many', '2');
  await next();
  await press('In 3 months');
  await next();
  await make();
  expect(made().goal).toMatchObject({ kind: 'checklist', target: 2, icon: 'plane' });
  expect(
    made()
      .items.map((i) => i.name)
      .sort(),
  ).toEqual(['Fès', 'Kyoto', 'Oslo']);
});

test('one that is done or not has nothing to fill in, and never reminds', async () => {
  await start();
  await press(/^Learn a language/);
  expect(inSheet().getByText(/There is nothing to fill in/).textContent).toContain('press I did it! and');
  await next();
  await press('End of 2027');
  expect(inSheet().queryByRole('heading', { name: 'Shall we remind you?' })).toBeNull();
  await next();
  expect(inSheet().getByText('It starts like this. Press I did it! to try it.')).toBeTruthy();
  await make();
  expect(made()).toMatchObject({ tag: 'languages', goal: { kind: 'once', done_on: null, reminders: 'none' } });
});

test('it can start on another day, and the reminders already over say that they won’t come', async () => {
  await start();
  await press(/^Save up/);
  await type('Number', '100');
  await next();
  await press('End of 2027');
  await press('Change the first day');
  await act(async () => typeDate(box('First day'), '1/1/2026'));
  await pick(/^Half/);
  expect(inSheet().queryByText(/already over/)).toBeNull();
  await pick(/^Quarters/);
  expect(inSheet().getByText('The ones already over won’t remind you.')).toBeTruthy();
  await act(async () => typeDate(box('First day'), 'someday'));
  await next();
  expect(heading()).toBe('When does it end?');
  expect(problems()).toHaveLength(1);
  await act(async () => typeDate(box('First day'), '1/2/2026'));
  await next();
  await make();
  expect(made().goal).toMatchObject({ first_day: '2026-02-01', last_day: '2027-12-31', reminders: 'quarters' });
});

test('its card is the real one, to press and write in, and nothing of it is stored', async () => {
  await start();
  await type('What do you want to achieve?', 'Read 12 books');
  await next();
  await pick(/^Add up to a number/);
  await type('Number', '12');
  await type('Unit', 'books');
  await next();
  await press('End of 2027');
  await next();
  const number = () => tried().querySelector('.goal-number')!.textContent!.replace(/\s+/g, ' ').trim();
  expect(inSheet().getByText('An example with 4 books. Press +1 to try it.')).toBeTruthy();
  expect(number()).toBe('4 of 12 books');
  await press('Add 1: Read 12 books', within(tried()));
  await waitFor(() => expect(number()).toBe('5 of 12 books'));
  // Its icon and why are of the same card.
  await type(/^Why do you want it/, 'I miss it');
  expect(number()).toBe('5 of 12 books');
  await act(async () => void fireEvent.click(inSheet().getByRole('switch')));
  await make();
  expect(made()).toMatchObject({ entries: [], goal: { why: 'I miss it', on_timeline: 0 } });
  expect(events).toEqual([]);
});

test('the last step says what is missing before, with the way there', async () => {
  await start();
  await press(/^Save up/);
  await type('Number', '100');
  await next();
  await press('End of 2027');
  await next();
  expect(sheet().querySelector('.cr-before')).toBeNull();
  // Going back to a step already done, and taking away what it needs.
  await press('Step 2: Measure');
  await type('Number', '');
  await press('Step 1: Name');
  await type('What do you want to achieve?', '');
  await press('Step 4: Save');
  const before = () => within(sheet().querySelector<HTMLElement>('.cr-before')!);
  expect(tried()).toBeNull();
  expect(before().getAllByRole('listitem')).toHaveLength(2);
  await press(/Measure/, before());
  expect(heading()).toBe('How will you know you got there?');
  await type('Number', '100');
  await press('Step 4: Save');
  await press('Make goal');
  expect(yearGoals()).toEqual([]);
  expect(heading()).toBe('What do you want to achieve?');
  expect(problems()).toEqual(['Write what you want to achieve.']);
  await type('What do you want to achieve?', 'Paint');
  expect(problems()).toEqual([]);
});

test('closing asks only with something typed, and Esc is the same', async () => {
  await start();
  await press('Close');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(asked).not.toHaveBeenCalled();
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Create my first goal' })));
  expect(timelineUnsaved()).toBe(false);
  await type('What do you want to achieve?', 'Read');
  expect(timelineUnsaved()).toBe(true);
  asked.mockReturnValueOnce(false);
  await press('Close');
  expect(box('What do you want to achieve?').value).toBe('Read');
  await act(async () => void fireEvent(sheet(), new Event('cancel', { cancelable: true })));
  expect(asked).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(timelineUnsaved()).toBe(false);
  // The next one starts anew.
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Create my first goal' })));
  expect(box('What do you want to achieve?').value).toBe('');
});

test('every tag is a page of the same sheet, and choosing one comes back with it', async () => {
  await having({ ...yearGoal('once', { name: 'Paint' }), tag: 'art' });
  await start('New goal');
  const offered = () => within(inSheet().getByRole('group', { name: 'Tag' })).getAllByRole('button').map((b) => b.textContent); // prettier-ignore
  // The user's own first, then the first of other groups; and all of them.
  expect(offered()).toHaveLength(5);
  expect(offered()[0]).toBe('Art');
  await type('What do you want to achieve?', 'Learn to dance');
  await press(/^See all/);
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  await press('Music');
  expect(box('What do you want to achieve?').value).toBe('Learn to dance');
  expect(offered()[0]).toBe('Music');
  expect(inSheet().getByRole('button', { name: 'Music' }).getAttribute('aria-pressed')).toBe('true');
  // Back from that page goes to the step, and asks nothing.
  await press(/^See all/);
  await press('Back');
  expect(heading()).toBe('What do you want to achieve?');
  expect(asked).not.toHaveBeenCalled();
});

test('Undo takes the goal out again, unless something was written in it, and then it says why', async () => {
  await start();
  const paint = async () => {
    await type('What do you want to achieve?', 'Paint');
    await next();
    await pick(/^Add up to a number/);
    await type('Number', '5');
    await next();
    await press('End of 2027');
    await next();
    await make();
  };
  const undo = () =>
    act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Undo: take out Paint' })));
  await paint();
  await undo();
  await waitFor(() => expect(yearGoals()).toEqual([]));
  expect(message()).toContain('Paint is not one of your goals any more.');
  expect((await repo.getYearGoals()).goals).toEqual([]);

  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Create my first goal' })));
  await paint();
  await repo.addGoalEntry(made().goal.id, { day: '2026-12-26', amount: 1 });
  await undo();
  await waitFor(() => expect(message()).not.toContain('one of your goals now'));
  expect(yearGoals()).toHaveLength(1);
});

test('a new goal is seen even when a tag or the search would hide it, and is brought to the screen', async () => {
  await having({ ...yearGoal('once', { name: 'Run a race' }), tag: 'sport' });
  await start('New goal');
  await press('Close');
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Sport' })));
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'New goal' })));
  await press(/^Save up/);
  await type('Number', '100');
  await next();
  await press('End of 2027');
  await next();
  await make();
  await nextFrame();
  expect(screen.getByRole('heading', { name: 'Save up', level: 4 })).toBeTruthy();
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
});

test('in Spanish, no word is missing on any of the steps, with the money after its number', async () => {
  setLanguage('es');
  await start('Crear mi primera meta');
  const words = () => {
    const attrs = [...sheet().querySelectorAll('[aria-label], [title], [placeholder]')].flatMap((el) =>
      ['aria-label', 'title', 'placeholder'].map((a) => el.getAttribute(a) ?? ''),
    );
    return [sheet().textContent ?? '', ...attrs].join('\n');
  };
  const isWhole = () => expect(words()).not.toMatch(/goalMaker\.|yearGoals\.|editor\.|\{\{/);
  isWhole();
  await press(/^Ahorrar/);
  await type('Número', '2.500');
  await type('Unidad', '€');
  isWhole();
  await press('Siguiente');
  await press('Fin de 2027');
  expect(inSheet().getByText(/^Para llegar:/).textContent).toMatch(/^Para llegar: \d+(,\d+)? € al mes$/);
  isWhole();
  await press('Siguiente');
  expect(tried().querySelector('.hint:last-child')!.textContent).toMatch(/^Un ejemplo con 840 €\./);
  isWhole();
});
