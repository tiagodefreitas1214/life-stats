// The changes of a goal in words: each field, before and after, in both languages, and what an Undo says it would do.
import { afterEach, expect, test } from 'vitest';
import type { Piece } from '../../../editor/entries';
import { effectOf } from '../../../goals/reading';
import { setLanguage } from '../../../i18n';
import type { YearGoalKind, YearGoalRow } from '../../../model/types';
import type { FieldChange, YearGoalChange } from '../../../repository/types';
import { yearGoal } from '../../../testing/yearGoals';
import { canUndoChange, dateOfChange, goalLines, iconOfChange, titleOfChange, undoSaid } from './changeSay';

const TODAY = '2027-07-17';
afterEach(() => setLanguage('en'));

const text = (pieces: readonly Piece[]) => pieces.map((p) => p.text).join('');
/** A change of one goal in lines: "Number: 24 books > 30 books". */
const said = (fields: FieldChange[], kind: YearGoalKind = 'sum', over: Partial<YearGoalRow> = {}) =>
  goalLines(fields, yearGoal(kind, over).goal, TODAY).map((l) => `${l.label}: ${text(l.before)} > ${text(l.after)}`);
const change = (over: Partial<YearGoalChange>): YearGoalChange => ({
  id: 'c1',
  at: '2027-03-01T10:00:00.000Z',
  kind: 'edit',
  fields: [],
  undoes: null,
  undoneBy: null,
  ...over,
});

test('each field says what it was and what it is, in the order the card asks for them', () => {
  expect(
    said(
      [
        { field: 'on_timeline', before: 1, after: 0 },
        { field: 'why', before: '', after: 'To rest' },
        { field: 'color', before: null, after: 'violet' },
        { field: 'icon', before: 'book-open', after: null },
        { field: 'tag', before: 'reading', after: null },
        { field: 'reminders', before: 'none', after: 'thirds' },
        { field: 'last_day', before: '2027-12-31', after: null },
        { field: 'first_day', before: '2027-01-01', after: '2026-12-01' },
        { field: 'decimals', before: 0, after: 1 },
        { field: 'target', before: 24, after: 30.5 },
        { field: 'name', before: 'Read', after: 'Read more' },
      ],
      'sum',
      { target: 30.5, unit: 'books', decimals: 1 },
    ),
  ).toEqual([
    'Name: Read > Read more',
    'Number: 24 books > 30.5 books',
    'Decimals: 0 > 1',
    'First day: 1 January > 1 December 2026',
    'Last day: 31 December > until you reach it',
    'Reminders: No > Thirds',
    'Tag: Reading > no tag',
    'Icon: Open book > no icon',
    'Colour: the tag’s > Violet',
    'Why: nothing > To rest',
    'Goes to the Timeline: yes > no',
  ]);
});

test('a number is said with the unit that was changed with it, and a time as a time', () => {
  const fields = [
    { field: 'target', before: 3000, after: 4000 },
    { field: 'unit', before: 'euros', after: '€' },
  ];
  expect(said(fields, 'sum', { target: 4000, unit: '€' })).toEqual([
    'Number: 3,000 euros > 4,000 €',
    'Unit: euros > €',
  ]);
  const time = { target: 1500, start_value: 1710, time_format: 'ms' as const, direction: 'down' as const };
  expect(said([{ field: 'start_value', before: 1710, after: 1800 }], 'value', time)).toEqual([
    'It started at: 28:30 > 30:00',
  ]);
});

test('a list says the names that go and come, and how many there were when only one side has any', () => {
  const items = (before: string[], after: string[]) => said([{ field: 'items', before, after }], 'checklist');
  expect(items(['Oslo', 'Faro'], ['Oslo', 'Cork', 'Braga'])).toEqual(['Items: Faro > Cork and Braga']);
  expect(items(['Oslo', 'Faro'], ['Oslo', 'Faro', 'Cork'])).toEqual(['Items: 2 items > 3 items: Cork']);
  expect(items(['Oslo', 'Faro'], ['Oslo'])).toEqual(['Items: 2 items: Faro > 1 item']);
  // Two with the same name are two.
  expect(items(['Run', 'Run'], ['Run'])).toEqual(['Items: 2 items: Run > 1 item']);
  expect(said([{ field: 'target', before: null, after: 3 }], 'checklist')).toEqual(['How many: All of them > 3']);
});

test('what the user wrote is marked as theirs, and a tag that is gone reads as none', () => {
  const [name, tag] = goalLines(
    [
      { field: 'name', before: 'Read', after: 'Leer' },
      { field: 'tag', before: 'no-longer-there', after: 'sport' },
    ],
    yearGoal('sum').goal,
    TODAY,
  );
  expect(name!.after).toEqual([{ text: 'Leer', user: true }]);
  expect(tag!.before).toEqual([{ text: 'no tag' }]);
  expect(tag!.after[0]!.user).toBeUndefined();
});

test('in Spanish too', () => {
  setLanguage('es');
  expect(
    said([
      { field: 'last_day', before: '2027-06-30', after: null },
      { field: 'reminders', before: 'half', after: 'quarters' },
      { field: 'color', before: null, after: 'teal' },
    ]),
  ).toEqual([
    'Último día: 30 de junio > hasta que la logres',
    'Recordatorios: Mitad > Cuartos',
    'Color: el de la etiqueta > Turquesa',
  ]);
});

test('an entry has the name and the icon of what it did', () => {
  const lines = (...fields: string[]) => fields.map((field) => ({ field, label: field, before: [], after: [] }));
  const title = (over: Partial<YearGoalChange>, ...fields: string[]) =>
    titleOfChange(change(over), [change({ id: 'c0' })], lines(...fields));
  expect(title({}, 'target')).toBe('target');
  expect(title({}, 'target', 'unit')).toBe('2 changes');
  expect(title({})).toBe('Changed');
  expect(title({ kind: 'more_time' }, 'last_day')).toBe('More time');
  expect(title({ kind: 'undo', undoes: 'c0' }, 'target')).toMatch(/^Undid the change of 1 Mar/);
  expect(title({ kind: 'undo', undoes: 'gone' })).toBe('Undid a change');
  expect(iconOfChange(change({}), lines('last_day'))).toBe('calendar-days');
  expect(iconOfChange(change({}), lines('last_day', 'target'))).toBe('square-pen');
  expect(iconOfChange(change({ kind: 'abandon' }), [])).toBe('circle-pause');
  expect(dateOfChange(change({}))).toMatch(/2027/);
});

test('its Undo is offered on what isn’t undone yet, and never on what its opposite undoes', () => {
  const kinds = ['create', 'edit', 'undo', 'more_time', 'abandon', 'take_up', 'delete', 'restore'] as const;
  expect(kinds.filter((kind) => canUndoChange(change({ kind })))).toEqual(['edit', 'undo', 'more_time']);
  expect(canUndoChange(change({ undoneBy: 'c2' }))).toBe(false);
});

test('an Undo says where the goal ends up, and what becomes of its event', () => {
  const effect = (before: Partial<YearGoalRow>, after: Partial<YearGoalRow>, entries: [string, number][] = []) => ({
    ...effectOf(
      yearGoal('sum', { target: 5, ...before }, entries),
      yearGoal('sum', { target: 5, ...after }, entries),
      TODAY,
    ),
    asksEvent: false,
    takes: null,
  });
  const over = effect({}, { last_day: '2027-06-30' });
  expect(undoSaid(change({}), over)).toEqual(['The goal will be out of time.']);
  expect(undoSaid(change({}), effect({}, {}))).toEqual([]);
  const same = effect({}, {}, [['2027-02-01', 5]]);
  const shown = (before: 0 | 1) => change({ fields: [{ field: 'on_timeline', before, after: 1 - before }] });
  expect(undoSaid(shown(1), same)).toEqual(['Its event will be on your Timeline.']);
  expect(undoSaid(shown(0), same)).toEqual(['Its event will leave your Timeline.']);
  expect(undoSaid(shown(0), effect({}, {}))).toEqual([]);
});
