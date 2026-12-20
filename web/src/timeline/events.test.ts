// The timeline's rules: what may be saved, what the search and tags show, grouping, and a month's span.
import { expect, test } from 'vitest';
import type { TimelineEvent } from '../repository/types';
import { byDay, countText, groupByMonth, monthBefore, monthSpan, problem, shownEvents } from './events';

const ev = (id: string, day: string, title: string, tags: string[] = [], text = ''): TimelineEvent => ({
  id,
  day,
  title,
  text,
  tags,
});
const EVENTS = [
  ev('1', '2025-11-20', 'Moved to Lisbon', ['change']),
  ev('2', '2026-01-05', 'New job', ['work', 'change'], 'Longer commute.'),
  ev('4', '2026-01-05', 'Flu', ['health']),
  ev('3', '2026-02-14', 'Trip to Porto', ['travel'], 'Long weekend by the sea.'),
];
const titles = (list: TimelineEvent[]) => list.map((e) => e.title);

test('an event needs a date, not in the future, and a title or a description', () => {
  expect(problem('', 'x', '', '2026-12-07')).toBe('Pick a date first.');
  expect(problem('2026-12-08', 'x', '', '2026-12-07')).toBe("An event can't be dated in the future.");
  expect(problem('2026-12-07', '', '', '2026-12-07')).toBe('Write a title or a description first.');
  expect(problem('2026-12-07', '', 'Only a description', '2026-12-07')).toBeNull();
  expect(problem('2026-12-07', 'Only a title', '', '2026-12-07')).toBeNull();
});

test('oldest first, and the same day in the order added', () => {
  expect(titles([...EVENTS].reverse().sort(byDay))).toEqual(['Moved to Lisbon', 'New job', 'Flu', 'Trip to Porto']);
});

test('newest first; the search looks in titles and descriptions, ignoring case and spaces around', () => {
  expect(titles(shownEvents(EVENTS, '', []))).toEqual(['Trip to Porto', 'Flu', 'New job', 'Moved to Lisbon']);
  expect(titles(shownEvents(EVENTS, '  LONG ', []))).toEqual(['Trip to Porto', 'New job']);
});

test('chosen tags show events with any of them; with the search, both must match', () => {
  expect(titles(shownEvents(EVENTS, '', ['change', 'health']))).toEqual(['Flu', 'New job', 'Moved to Lisbon']);
  expect(titles(shownEvents(EVENTS, 'job', ['change']))).toEqual(['New job']);
  expect(shownEvents(EVENTS, 'nothing like this', [])).toEqual([]);
});

test('the count says how many of all the events are shown', () => {
  expect(countText(4, 4)).toBe('4 events');
  expect(countText(1, 1)).toBe('1 event');
  expect(countText(1, 4)).toBe('1 event of 4');
});

test('grouped by year, then month, in the order given', () => {
  const groups = groupByMonth(shownEvents(EVENTS, '', []));
  expect(groups.map((y) => [y.year, y.months.map((m) => [m.month, titles(m.list)])])).toEqual([
    [
      '2026',
      [
        ['2026-02', ['Trip to Porto']],
        ['2026-01', ['Flu', 'New job']],
      ],
    ],
    ['2025', [['2025-11', ['Moved to Lisbon']]]],
  ]);
});

test("a month's numbers start no earlier than the tracker and end no later than today", () => {
  expect(monthSpan('2026-02', '2026-01-01', '2026-12-07')).toEqual(['2026-02-01', '2026-02-28']);
  expect(monthSpan('2026-01', '2026-01-15', '2026-12-07')).toEqual(['2026-01-15', '2026-01-31']);
  expect(monthSpan('2026-12', '2026-01-01', '2026-12-07')).toEqual(['2026-12-01', '2026-12-07']);
  expect(monthSpan('2026-03', undefined, '2026-12-07')).toEqual(['2026-03-01', '2026-03-31']);
  expect(monthBefore('2026-01')).toBe('2025-12');
});
