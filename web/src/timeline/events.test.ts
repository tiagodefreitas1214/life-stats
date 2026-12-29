// The timeline's rules: what may be saved, what the search and tags show, and the months.
import { expect, test } from 'vitest';
import type { TimelineEvent } from '../repository/types';
import { byDay, countText, groupByMonth, isChanged, problemsOf, shownEvents } from './events';

const ev = (id: string, day: string, title: string, tags: string[] = [], text = ''): TimelineEvent => ({
  id,
  day,
  title,
  text,
  tags,
  kind: 'note',
  goal: null,
});
const EVENTS = [
  ev('1', '2025-11-20', 'Moved to Lisbon', ['change']),
  ev('2', '2026-01-05', 'New job', ['work', 'change'], 'Longer commute.'),
  ev('4', '2026-01-05', 'Flu', ['health']),
  ev('3', '2026-02-14', 'Trip to Porto', ['travel'], 'Long weekend by the sea.'),
];
const titles = (list: TimelineEvent[]) => list.map((e) => e.title);

const draft = (day: string, title: string, text = '', tags: string[] = []) => ({ day, title, text, tags });

test('an event needs a date, not in the future, and a title or a text: each said at its box', () => {
  const said = (day: string, title: string, text = '') => problemsOf(draft(day, title, text), '2026-12-07');
  expect(said('', 'x')).toEqual({ title: null, day: 'Pick a date first.' });
  expect(said('2026-12-08', 'x')).toEqual({ title: null, day: 'Choose today or a day before it.' });
  expect(said('2026-12-07', ' ', '\n')).toEqual({
    title: 'Write what happened, or how it affected you.',
    day: null,
  });
  expect(said('2026-12-07', '', 'Only a text')).toEqual({ title: null, day: null });
  expect(said('2026-12-07', 'Only a title')).toEqual({ title: null, day: null });
});

test('a form is changed by its words, its day or its tags, not by spaces around or the order of the tags', () => {
  const first = draft('2026-12-07', 'Flu', 'A week', ['health', 'work']);
  expect(isChanged(draft('2026-12-07', ' Flu ', 'A week\n', ['work', 'health']), first)).toBe(false);
  expect(isChanged({ ...first, day: '2026-12-06' }, first)).toBe(true);
  expect(isChanged({ ...first, title: '' }, first)).toBe(true);
  expect(isChanged({ ...first, tags: ['health'] }, first)).toBe(true);
});

test('oldest first, and the same day in the order added', () => {
  expect(titles([...EVENTS].reverse().sort(byDay))).toEqual(['Moved to Lisbon', 'New job', 'Flu', 'Trip to Porto']);
});

test('newest first; the search looks in titles and descriptions, with capitals, accents and spaces aside', () => {
  expect(titles(shownEvents(EVENTS, '', []))).toEqual(['Trip to Porto', 'Flu', 'New job', 'Moved to Lisbon']);
  expect(titles(shownEvents(EVENTS, '  LONG ', []))).toEqual(['Trip to Porto', 'New job']);
  const spanish = [
    ev('5', '2026-03-01', 'Vacaciones en Málaga'),
    ev('6', '2026-03-02', 'El médico', [], 'Nada\ngrave'),
  ];
  expect(titles(shownEvents(spanish, 'malaga', []))).toEqual(['Vacaciones en Málaga']);
  expect(titles(shownEvents(spanish, 'MÉDICO', []))).toEqual(['El médico']);
  expect(titles(shownEvents(spanish, 'nada grave', []))).toEqual(['El médico']); // over two lines
  expect(shownEvents(spanish, 'medico nada', [])).toEqual([]); // never half in the title and half in the text
});

test('chosen tags show events with any of them; with the search, both must match', () => {
  expect(titles(shownEvents(EVENTS, '', ['change', 'health']))).toEqual(['Flu', 'New job', 'Moved to Lisbon']);
  expect(titles(shownEvents(EVENTS, 'job', ['change']))).toEqual(['New job']);
  expect(shownEvents(EVENTS, 'nothing like this', [])).toEqual([]);
});

test('the count says how many of all the events are shown', () => {
  expect(countText(1, 4)).toBe('1 event of 4');
  expect(countText(0, 4)).toBe('0 events of 4');
});

test('grouped by month, in the order given', () => {
  const groups = groupByMonth(shownEvents(EVENTS, '', []));
  expect(groups.map((m) => [m.month, titles(m.list)])).toEqual([
    ['2026-02', ['Trip to Porto']],
    ['2026-01', ['Flu', 'New job']],
    ['2025-11', ['Moved to Lisbon']],
  ]);
});
