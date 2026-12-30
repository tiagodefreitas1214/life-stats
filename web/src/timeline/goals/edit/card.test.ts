// The lines of the card that edits a goal: which ones each goal has, what each says it is now, and what changes.
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Piece } from '../../../editor/entries';
import { standingOf } from '../../../goals/groups';
import { setLanguage } from '../../../i18n';
import type { YearGoalKind, YearGoalRow } from '../../../model/types';
import type { YearGoal } from '../../../repository/types';
import { fakeToday } from '../../../testing/clock';
import { yearGoal } from '../../../testing/yearGoals';
import { formOf } from '../make/form';
import { isKept, leastSaid, linesByPart, measureSaid, nowSaid, partOf, partsShown, type Part } from './card';

const TODAY = '2027-07-17';
beforeEach(() => fakeToday(TODAY));
afterEach(() => setLanguage('en'));

type Written = Parameters<typeof yearGoal>[2];
const goal = (kind: YearGoalKind, over: Partial<YearGoalRow> = {}, written: Written = [], tag: string | null = null) =>
  ({ ...yearGoal(kind, over, written), tag }) as YearGoal;
const text = (pieces: readonly Piece[]) => pieces.map((p) => p.text).join('');
const now = (part: Part, of: YearGoal) => text(nowSaid(part, of, TODAY));

test('the number says what is wanted, how far it is and the least it can be', () => {
  const books = goal('sum', { target: 12, unit: 'books' }, [['2027-02-01', 7]]);
  expect(now('number', books)).toBe('12 books · 7 so far, 8 at least');
  expect(now('number', goal('sum', { target: 12, unit: 'books' }))).toBe('12 books');
  const weight = goal('value', { target: 75, start_value: 82, direction: 'down', counts: 'end', unit: 'kg', decimals: 1 }, [['2027-07-10', 78.1]]); // prettier-ignore
  expect(now('number', weight)).toBe('From 82 kg to 75 kg · now 78.1 kg, 78 kg at most');
  expect(now('number', goal('average', { target: 9, direction: 'up' }, [['2027-02-01', 7]]))).toBe('9');
  // Reached, there is no least to say: it stays as it is.
  expect(leastSaid(goal('sum', { target: 5 }, [['2027-02-01', 7]]))).toBeNull();
  setLanguage('es');
  expect(now('number', books)).toBe('12 books · llevas 7, mínimo 8');
});

test('a list says how many items it has, how many are asked for and how many are done', () => {
  const places = [['Oslo', null], ['Faro', '2027-06-02'], ['Cork', null]] as Written; // prettier-ignore
  expect(now('number', goal('checklist', {}, places))).toBe('3 items · 1 done');
  expect(now('number', goal('checklist', { target: 2 }, places))).toBe('2 of 3 items · 1 done');
  expect(now('number', goal('checklist', {}, [['Oslo', null]]))).toBe('1 item');
});

test('the days, the reminders and the looks say what they hold', () => {
  const of = goal('sum', { target: 5, reminders: 'thirds', icon: 'book-open' }, [], 'reading');
  expect(now('dates', of)).toBe('1 Jan to 31 Dec 2027');
  expect(now('dates', goal('sum', { first_day: '2026-09-17', last_day: '2027-02-24' }))).toBe('17 Sept 2026 to 24 Feb 2027'); // prettier-ignore
  expect(now('dates', goal('sum', { last_day: null }))).toBe('From 1 Jan, until you reach it');
  expect(now('reminders', of)).toBe('Thirds: 3 May and 1 September');
  expect(now('reminders', goal('sum'))).toBe('No');
  expect(now('looks', of)).toBe('Reading · Open book');
  expect(now('looks', goal('sum', { color: 'teal' }))).toBe('No tag · no icon · Teal');
  expect(now('why', of)).toBe('Nothing written');
  expect(now('why', goal('sum', { why: 'To rest' }))).toBe('To rest');
  expect(now('timeline', of)).toBe('It goes to the Timeline when you reach it');
  expect(now('timeline', goal('sum', { target: 5 }, [['2027-02-01', 5]]))).toBe('It is on your Timeline');
  expect(now('timeline', goal('sum', { on_timeline: 0 }))).toBe('It doesn’t go to the Timeline');
});

test('how it is measured says every choice that can’t change', () => {
  expect(measureSaid(goal('sum'))).toBe('Add up to a number. It doesn’t change.');
  expect(measureSaid(goal('value', { counts: 'any', direction: 'up' }))).toBe(
    'Reach a value, reach it once. It doesn’t change.',
  );
  expect(measureSaid(goal('average', { direction: 'down' }))).toBe('An average, better when lower. It doesn’t change.');
  expect(measureSaid(goal('once'))).toBe('Yes or no. It doesn’t change.');
});

test('a goal has a line only for what it can have', () => {
  const parts = (of: YearGoal) => partsShown(formOf(of));
  const all = ['name', 'number', 'dates', 'reminders', 'looks', 'why', 'timeline'];
  expect(parts(goal('sum'))).toEqual(all);
  expect(parts(goal('sum', { last_day: null }))).toEqual(all.filter((p) => p !== 'reminders'));
  expect(parts(goal('once'))).toEqual(all.filter((p) => p !== 'number' && p !== 'reminders'));
});

test('a reached goal keeps its days, and its number: its unit can still be written another way', () => {
  const sum = goal('sum', { target: 5, unit: 'km' }, [['2027-02-01', 5]]);
  const time = goal('sum', { target: 300, time_format: 'hm' }, [['2027-02-01', 300]]);
  expect(standingOf(sum, TODAY).group).toBe('reached');
  expect(isKept('dates', 'reached', sum)).toBe(true);
  expect(isKept('number', 'reached', sum)).toBe(false);
  expect(isKept('number', 'reached', time)).toBe(true);
  expect(isKept('dates', 'active', sum)).toBe(false);
  expect(isKept('name', 'reached', sum)).toBe(false);
});

test('what changes goes to the line that asks for it, the tag with the looks', () => {
  const was = goal('sum', { target: 5, unit: 'km' }, [], 'sport');
  const is = { ...was, tag: 'reading', goal: { ...was.goal, target: 9, unit: 'miles', last_day: null } };
  const lines = linesByPart(was, is, TODAY);
  expect([...lines.keys()]).toEqual(['number', 'dates', 'looks']);
  expect(lines.get('number')!.map((l) => `${text(l.before)} > ${text(l.after)}`)).toEqual([
    '5 km > 9 miles',
    'km > miles',
  ]);
  expect(text(lines.get('looks')![0]!.after)).toBe('Reading');
  expect(linesByPart(was, was, TODAY).size).toBe(0);
  expect(partOf('item-3f')).toBe('number');
  expect(partOf('start')).toBe('number');
});
