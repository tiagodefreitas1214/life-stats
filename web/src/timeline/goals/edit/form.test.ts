// The form of a goal that is being changed (make/form.ts): it opens saying the goal as it is, whatever it is, and says a change
// or, at the field it is written in, why there can't be one. And the form of one to do again, which says another goal.
import { beforeEach, expect, test } from 'vitest';
import { seeded } from '../../../demo/random';
import { standingOf } from '../../../goals/groups';
import type { YearGoalKind, YearGoalRow } from '../../../model/types';
import type { YearGoal } from '../../../repository/types';
import { seedStore } from '../../../testing/fixtures';
import { randomYearGoal, yearGoal } from '../../../testing/yearGoals';
import { planRepeatYearGoal } from '../../../repository/yearGoalEnds';
import { formAgain, formOf, madeOf, newItem, withNumbers, worldOf, type GoalForm } from '../make/form';
import { changesOf } from './card';

const TODAY = '2027-07-17';
beforeEach(() => seedStore());

type Written = Parameters<typeof yearGoal>[2];
const goal = (kind: YearGoalKind, over: Partial<YearGoalRow> = {}, written: Written = []) =>
  ({ ...yearGoal(kind, over, written), tag: null }) as YearGoal;

/** The fields a change of the form changes in the goal. */
const changed = (was: YearGoal, change: (form: GoalForm) => GoalForm) => {
  const { goal: now, problems } = madeOf(change(formOf(was)), TODAY, was);
  expect([...problems]).toEqual([]);
  return Object.fromEntries(changesOf(was, now!).map((c) => [c.field, c.after]));
};
/** Where a change is refused, and why. */
const refused = (was: YearGoal, change: (form: GoalForm) => GoalForm) => {
  const { goal: now, problems } = madeOf(change(formOf(was)), TODAY, was);
  expect(now).toBeNull();
  return Object.fromEntries([...problems].map(([field, [text]]) => [field, text]));
};

test('any goal there is opens saying itself, with nothing wrong and nothing changed', () => {
  const { next } = seeded(727);
  let seen = 0;
  for (let i = 0; i < 600; i++) {
    const was: YearGoal = { ...randomYearGoal(next), tag: null };
    if (standingOf(was, TODAY).group === 'abandoned') continue;
    seen++;
    const form = formOf(was);
    const { goal: now, problems } = madeOf(form, TODAY, was);
    expect([...problems], JSON.stringify(was.goal)).toEqual([]);
    expect(changesOf(was, now!)).toEqual([]);
  }
  expect(seen).toBeGreaterThan(400);
});

test('the number, the unit and the days change, and only what was touched', () => {
  const books = goal('sum', { target: 12, unit: 'books' }, [['2027-02-01', 7]]);
  expect(changed(books, (f) => withNumbers(f, 'sum', { target: '20', unit: 'novels' }))).toEqual({ target: 20, unit: 'novels' }); // prettier-ignore
  expect(changed(books, (f) => ({ ...f, last: null }))).toEqual({ last_day: null });
  expect(changed(books, (f) => ({ ...f, name: 'Read', why: 'To rest', color: 'teal', onTimeline: false }))).toEqual({
    name: 'Read',
    why: 'To rest',
    color: 'teal',
    on_timeline: 0,
  });
});

test('a new number with decimals takes the ones it needs, and what was typed is never read as a time', () => {
  const books = goal('sum', { target: 12 });
  expect(changed(books, (f) => withNumbers(f, 'sum', { target: '12.5' }))).toEqual({ target: 12.5, decimals: 1 });
  expect(refused(books, (f) => withNumbers(f, 'sum', { target: '12:30' }))).toEqual({ target: 'Write a number.' });
});

test('a number already done is refused at its field, and so is one past the start of a value', () => {
  const books = goal('sum', { target: 12 }, [['2027-02-01', 7]]);
  expect(refused(books, (f) => withNumbers(f, 'sum', { target: '7' }))).toEqual({
    target: 'This is already done: choose a number still to reach.',
  });
  expect(changed(books, (f) => withNumbers(f, 'sum', { target: '8' }))).toEqual({ target: 8 });
  const weight = goal('value', { target: 75, start_value: 82, direction: 'down', counts: 'end' });
  expect(refused(weight, (f) => withNumbers(f, 'value', { target: '90' }))).toEqual({
    target: 'It can’t start at the number to reach, or past it.',
  });
  expect(refused(weight, (f) => withNumbers(f, 'value', { start: '70' }))).toEqual({
    start: 'It can’t start at the number to reach, or past it.',
  });
});

test('the days: none that leaves out what was written, and no last day already past', () => {
  const books = goal('sum', { target: 12 }, [['2027-02-01', 7]]);
  expect(Object.keys(refused(books, (f) => ({ ...f, first: '2027-03-01' })))).toEqual(['first']);
  expect(refused(books, (f) => ({ ...f, last: '2027-07-16' }))).toEqual({ last: 'Choose today or a later day.' });
  expect(changed(books, (f) => ({ ...f, last: TODAY }))).toEqual({ last_day: TODAY });
});

test('a list: an item more, one with another name, and never without the last one to tick', () => {
  const places = goal('checklist', {}, [['Oslo', null], ['Faro', '2027-06-02']]); // prettier-ignore
  const items = (f: GoalForm, name: string) => f.items.find((i) => i.name === name)!;
  expect(changed(places, (f) => ({ ...f, items: [...f.items, newItem('Cork'), newItem('')] }))).toEqual({
    items: expect.arrayContaining(['Oslo', 'Faro', 'Cork']) as string[],
  });
  expect(Object.keys(refused(places, (f) => ({ ...f, items: [items(f, 'Faro')] })))).toEqual(['items']);
  expect(changed(places, (f) => ({ ...f, items: f.items.map((i) => (i.name === 'Oslo' ? { ...i, name: 'Bergen' } : i)) }))).toEqual({ items: expect.arrayContaining(['Bergen', 'Faro']) as string[] }); // prettier-ignore
});

// ------------------------------------------------------------ do it again

const LAST = '2028-06-30';
/** What is made of the form of a goal to do again, once its last day is chosen. */
const again = (was: YearGoal, change: (form: GoalForm) => GoalForm = (f) => f) => {
  const form = formAgain(was);
  return madeOf(change(form.last === null ? form : { ...form, last: LAST }), TODAY, was, { again: true });
};

test('any goal done again is the one the Repository makes, unless where its value starts has to be said', () => {
  const { next } = seeded(271);
  const seen = { made: 0, asked: 0 };
  for (let i = 0; i < 600; i++) {
    const was: YearGoal = { ...randomYearGoal(next), tag: null };
    const { group } = standingOf(was, TODAY);
    if (group !== 'out_of_time' && group !== 'reached') continue;
    const { draft, goal: made, problems } = again(was);
    if (problems.size) {
      // Its last value is already where the number is.
      expect([...problems.keys()], JSON.stringify(was.goal)).toEqual(['start']);
      seen.asked++;
      continue;
    }
    seen.made++;
    const { first_day, last_day, target, start_value, decimals, reminders } = draft.goal;
    const asked = { first_day, last_day, target, start_value, decimals, reminders };
    const saved = planRepeatYearGoal(was.goal.id, asked, worldOf(TODAY, was)).next;
    expect(changesOf({ ...saved, tag: null }, made!)).toEqual([]);
    expect(made!.entries).toEqual([]);
    expect([first_day, last_day]).toEqual([TODAY, was.goal.last_day === null ? null : LAST]);
  }
  expect(seen.made).toBeGreaterThan(150);
  expect(seen.asked).toBeGreaterThan(5);
});

test('done again, a value starts from the last one written, and another number or start is asked for past it', () => {
  const weight = goal(
    'value',
    { target: 75, start_value: 82, direction: 'down', counts: 'end', last_day: '2027-06-30' },
    [['2027-06-01', 74]],
  );
  expect(formAgain(weight).value.start).toBe('74');
  expect([...again(weight).problems.keys()]).toEqual(['start']);
  const lower = again(weight, (f) => withNumbers(f, 'value', { target: '72' }));
  expect([lower.goal!.goal.start_value, lower.goal!.goal.target]).toEqual([74, 72]);
  expect(again(weight, (f) => withNumbers(f, 'value', { start: '80' })).goal!.goal.start_value).toBe(80);
});

test('done again, its last day is still to choose', () => {
  const books = goal('sum', { target: 12, last_day: '2027-06-30' }, [['2027-02-01', 12]]);
  expect([formAgain(books).first, formAgain(books).last]).toEqual([null, '']);
  expect([...madeOf(formAgain(books), TODAY, books, { again: true }).problems.keys()]).toEqual(['last']);
});
