// The form of a goal being made, with no page: the goal it says, for each way of measuring; what an idea, a number typed as a
// time and a pasted list bring with them; its icon; and each thing that is missing or wrong, at the field it is written in.
import { beforeEach, describe, expect, test } from 'vitest';
import { setLanguage, t } from '../../../i18n';
import { addDays } from '../../../metrics/calendar';
import type { YearGoalFields } from '../../../repository/types';
import { seedStore } from '../../../testing/fixtures';
import {
  canRemind,
  decimalsOf,
  iconOf,
  madeOf,
  needsLast,
  newGoalForm,
  newItem,
  stepOf,
  tagOf,
  withIdea,
  withNumbers,
  withPasted,
  type GoalForm,
} from './form';
import { IDEA_KEYS, IDEAS } from './ideas';

const TODAY = '2027-03-10';
const END = '2027-12-31';

beforeEach(() => seedStore());

/** A whole goal with only its name and its last day said, and then what a test adds. */
const form = (over: Partial<GoalForm> = {}): GoalForm => ({
  ...newGoalForm(),
  name: 'Something',
  last: END,
  kind: 'once',
  ...over,
});
const sum = (over: Partial<GoalForm['sum']> = {}) =>
  form({ kind: 'sum', sum: { ...newGoalForm().sum, target: '12', ...over } });
const value = (over: Partial<GoalForm['value']> = {}) =>
  form({ kind: 'value', value: { ...newGoalForm().value, start: '82', target: '75', ...over } });
const average = (over: Partial<GoalForm['average']> = {}) =>
  form({ kind: 'average', average: { ...newGoalForm().average, target: '8', ...over } });
const list = (names: string[], over: Partial<GoalForm> = {}) =>
  form({ kind: 'checklist', items: names.map((name) => newItem(name)), ...over });

/** What would be saved, when nothing is wrong. */
const said = (f: GoalForm): Partial<YearGoalFields> => {
  const { goal, problems, draft } = madeOf(f, TODAY);
  expect([...problems]).toEqual([]);
  expect(goal).not.toBeNull();
  return draft.goal;
};
/** The fields with a problem, and what each one says. */
const wrong = (f: GoalForm) => {
  const { goal, problems } = madeOf(f, TODAY);
  expect(goal).toBeNull();
  return Object.fromEntries([...problems].map(([field, [text]]) => [field, text]));
};

describe('the goal it says', () => {
  test('one of each kind, with what the others hold left out', () => {
    expect(said(sum({ unit: 'books' }))).toMatchObject({
      kind: 'sum',
      name: 'Something',
      target: 12,
      unit: 'books',
      decimals: 0,
      time_format: null,
      start_value: null,
      direction: null,
      counts: null,
      first_day: TODAY,
      last_day: END,
      reminders: 'none',
      on_timeline: 1,
    });
    expect(said(value({ unit: 'kg' }))).toMatchObject({
      kind: 'value',
      start_value: 82,
      target: 75,
      direction: 'down',
      counts: 'end',
      unit: 'kg',
    });
    expect(said(average({ way: 'down' }))).toMatchObject({
      kind: 'average',
      target: 8,
      direction: 'down',
      start_value: null,
      counts: null,
    });
    expect(said(list(['Rome', '  ', 'Oslo']))).toMatchObject({ kind: 'checklist', target: null, unit: null });
    expect(said(form())).toMatchObject({ kind: 'once', target: null, decimals: null });
  });

  test('a list has the items that say something, and how many of them are wanted', () => {
    const some = list(['Rome', '', 'Oslo', 'Fès'], { only: '2' });
    expect(said(some).target).toBe(2);
    expect(madeOf(some, TODAY).goal!.items.map((i) => i.name)).toEqual(['Rome', 'Oslo', 'Fès']);
  });

  test('its two numbers say which way is good, and it is asked only with no start', () => {
    expect(said(value({ start: '10', target: '15' })).direction).toBe('up');
    expect(said(value({ start: '10', target: '5' })).direction).toBe('down');
    expect(said(value({ start: '', target: '5', counts: 'any', way: 'down' }))).toMatchObject({
      start_value: null,
      direction: 'down',
    });
    expect(wrong(value({ start: '', target: '5', counts: 'any' }))).toEqual({
      way: 'Say which way is good: up or down.',
    });
  });

  test('its days: today or another first one, the last one, or none until it is reached', () => {
    expect(said(form({ first: '2027-01-01' })).first_day).toBe('2027-01-01');
    expect(said(form({ first: addDays(TODAY, 30) })).first_day).toBe(addDays(TODAY, 30));
    expect(said(form({ last: null })).last_day).toBeNull();
  });

  test('reminders go with a last day and something to check on the way', () => {
    expect(said({ ...sum(), reminders: 'quarters' }).reminders).toBe('quarters');
    expect(said({ ...sum(), reminders: 'quarters', last: null }).reminders).toBe('none');
    expect(said(form({ reminders: 'half' })).reminders).toBe('none');
    expect(canRemind(sum())).toBe(true);
    expect(canRemind(form())).toBe(false);
  });

  test('a tag that was deleted meanwhile isn’t saved', () => {
    expect(tagOf(form({ tag: 'money' }))).toBe('money');
    expect(tagOf(form({ tag: 'one-that-is-gone' }))).toBeNull();
    expect(madeOf(form({ tag: 'one-that-is-gone' }), TODAY).draft.tag).toBeNull();
    expect(madeOf(form({ tag: 'money' }), TODAY).goal!.tag).toBe('money');
  });
});

describe('a number', () => {
  test('is read with the comma or the point of the language', () => {
    expect(said(sum({ target: '2,500' })).target).toBe(2500);
    setLanguage('es');
    expect(said(sum({ target: '2.500' })).target).toBe(2500);
    expect(said(sum({ target: '2,5' }))).toMatchObject({ target: 2.5, decimals: 1 });
  });

  test('has the decimals it was typed with, and a value or an average room for finer ones', () => {
    expect(decimalsOf(sum(), 'sum')).toBe(0);
    expect(decimalsOf(sum({ target: '2.25' }), 'sum')).toBe(2);
    expect(decimalsOf(value(), 'value')).toBe(3);
    expect(decimalsOf(average(), 'average')).toBe(2);
    expect(decimalsOf(average({ target: '7.125' }), 'average')).toBe(3);
    // What is chosen is what it has, even when a number typed no longer fits, and then it says so.
    expect(decimalsOf(value({ decimals: 0 }), 'value')).toBe(0);
    expect(Object.keys(wrong(sum({ target: '2.5', decimals: 0 })))).toEqual(['target']);
  });

  test('typed as a time is one: minutes and seconds of a value, hours of a sum', () => {
    const mark = withNumbers(value({ start: '' }), 'value', { start: '28:30' });
    expect(mark.value.time).toBe('ms');
    expect(said(withNumbers(mark, 'value', { target: '24:30' }))).toMatchObject({
      start_value: 28 * 60 + 30,
      target: 24 * 60 + 30,
      time_format: 'ms',
      decimals: 0,
      unit: null,
      direction: 'down',
    });
    const hours = withNumbers(sum(), 'sum', { target: '100 h' });
    expect(said(hours)).toMatchObject({ target: 6000, time_format: 'hm' });
    // One that isn't a time stays a number, and once it is one it is so until it is changed.
    expect(withNumbers(sum(), 'sum', { target: '100' }).sum.time).toBeNull();
    expect(withNumbers(hours, 'sum', { target: '100' }).sum.time).toBe('hm');
    expect(withNumbers(hours, 'sum', { time: null }).sum.time).toBeNull();
  });

  test('what each kind holds stays while another is looked at', () => {
    const both = withNumbers(withNumbers(form(), 'sum', { target: '12' }), 'average', { target: '8' });
    expect([both.sum.target, both.average.target, both.value.target]).toEqual(['12', '8', '']);
  });
});

describe('an idea', () => {
  test('fills in the name, how it is measured, the icon and the tag, and never a number', () => {
    for (const key of IDEA_KEYS) {
      const f = withIdea(newGoalForm(), key);
      expect(f).toMatchObject({ kind: IDEAS[key].kind, tag: IDEAS[key].tag, name: t('goalMaker.idea.' + key) });
      expect(iconOf(f), key).toBe(IDEAS[key].icon);
      expect([f.sum, f.value, f.average], key).toEqual([newGoalForm().sum, newGoalForm().value, newGoalForm().average]);
    }
  });

  test('keeps a name the user wrote, and takes the place of another idea’s', () => {
    expect(withIdea(form({ name: 'A trip to Japan' }), 'save').name).toBe('A trip to Japan');
    expect(withIdea(withIdea(newGoalForm(), 'race'), 'save').name).toBe('Save up');
  });
});

describe('its icon', () => {
  test('is the one that fits the name, else the idea’s, else the tag’s, else none', () => {
    expect(iconOf(form({ name: 'Read 12 books' }))).toBe('book-open');
    expect(iconOf({ ...withIdea(newGoalForm(), 'save'), name: 'Zzyzx' })).toBe('piggy-bank');
    expect(iconOf(form({ name: 'Zzyzx' }))).toBeNull();
    expect(iconOf(form({ name: 'Zzyzx', tag: 'travel' }))).not.toBeNull();
  });

  test('is the one chosen, or none, whatever the name says after', () => {
    expect(iconOf(form({ name: 'Read 12 books', icon: 'plane' }))).toBe('plane');
    expect(iconOf(form({ name: 'Read 12 books', icon: null }))).toBeNull();
  });
});

describe('a list pasted in an item', () => {
  const items = [newItem('Rome'), newItem()];
  const pasted = (id: string, text: string) => withPasted(items, id, text)?.map((i) => i.name);

  test('makes an item of each line, in the place of an empty one or after one that says something', () => {
    expect(pasted(items[1]!.id, 'Oslo\nFès\r\n\r\n  Kyoto ')).toEqual(['Rome', 'Oslo', 'Fès', 'Kyoto']);
    expect(pasted(items[0]!.id, 'Oslo\nFès')).toEqual(['Rome', 'Oslo', 'Fès', '']);
  });

  test('leaves out what marks the lines as a list, and nothing of what they say', () => {
    expect(pasted(items[1]!.id, '- Oslo\n• Fès\n3. Kyoto\n4) 7 Rings\n2001: A Space Odyssey')).toEqual([
      'Rome',
      'Oslo',
      'Fès',
      'Kyoto',
      '7 Rings',
      '2001: A Space Odyssey',
    ]);
  });

  test('one line is pasted as any text', () => {
    expect(pasted(items[1]!.id, 'Oslo')).toBeUndefined();
    expect(pasted(items[1]!.id, 'Oslo\n\n')).toBeUndefined();
  });
});

describe('what is missing or wrong is said at its field, on its step', () => {
  test('nothing written yet', () => {
    const problems = wrong(newGoalForm());
    expect(problems).toEqual({
      name: 'Write what you want to achieve.',
      kind: 'Choose one of the five.',
      last: 'Choose a last day, or “Until I reach it”.',
    });
    expect(Object.keys(problems).map(stepOf)).toEqual([1, 2, 3]);
  });

  test('a number that is missing, or isn’t one', () => {
    expect(Object.keys(wrong(sum({ target: '' })))).toEqual(['target']);
    expect(wrong(sum({ target: 'a dozen' }))).toEqual({ target: t('yearGoals.writeNumber') });
    expect(wrong(sum({ target: 'soon', time: 'hm' }))).toEqual({ target: 'Write a time, such as 24:30.' });
    expect(Object.keys(wrong(sum({ target: '0' })))).toEqual(['target']);
    expect(Object.keys(wrong(value({ start: '', target: '' })))).toEqual(['start', 'target']);
    expect(Object.keys(wrong(value({ start: '75', target: '75' })))).toHaveLength(1);
    expect(stepOf('target')).toBe(2);
    expect(stepOf('start')).toBe(2);
  });

  test('a list with nothing in it, with an item too long, or asking for more than there are', () => {
    expect(wrong(list(['', ' ']))).toEqual({ items: 'Write at least one item.' });
    const long = list(['Rome', 'x'.repeat(61)]);
    expect(Object.keys(wrong(long))).toEqual(['item-' + long.items[1]!.id]);
    expect(wrong(list(['Rome', 'Oslo'], { only: '' }))).toEqual({ only: 'Write how many of them you want.' });
    expect(Object.keys(wrong(list(['Rome', 'Oslo'], { only: '3' })))).toEqual(['only']);
  });

  test('its days', () => {
    expect(needsLast(value())).toBe(true);
    expect(needsLast(average())).toBe(true);
    expect(needsLast(value({ counts: 'any' }))).toBe(false);
    expect(needsLast(sum())).toBe(false);
    expect(wrong({ ...value(), last: '' })).toEqual({ last: 'Choose the last day.' });
    // “Until I reach it” chosen before it was measured by its end.
    expect(Object.keys(wrong({ ...value(), last: null }))).toEqual(['last']);
    expect(Object.keys(wrong(form({ last: '31/31/2027' })))).toEqual(['last']);
    expect(Object.keys(wrong(form({ first: 'someday' })))).toEqual(['first']);
    expect(wrong(form({ first: '' }))).toEqual({ first: 'Choose the first day.' });
    expect(Object.keys(wrong(form({ first: '2028-01-01' })))).toHaveLength(1);
  });
});
