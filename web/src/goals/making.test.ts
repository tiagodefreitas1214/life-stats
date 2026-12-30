// What is offered as a goal is made: the last days, from the day it starts, and the tags the user has most.
import { expect, test } from 'vitest';
import { lastDays, newLastDays, offeredTags } from './making';

const days = (first: string, today: string) => lastDays(first, today).map((d) => d.day);

test('the last days are whole months from the first one, and the end of a year that is far enough', () => {
  expect(days('2027-01-01', '2026-12-26')).toEqual(['2027-03-31', '2027-06-30', '2027-12-31']);
  // Today, five days before the end of the year: the next one's.
  expect(days('2026-12-26', '2026-12-26')).toEqual(['2027-03-25', '2027-06-25', '2027-12-31']);
  // One that began long ago counts from today.
  expect(days('2027-01-01', '2027-07-10')).toEqual(['2027-10-09', '2028-01-09', '2027-12-31']);
  expect(days('2027-10-15', '2027-10-15').at(-1)).toBe('2028-12-31');
  expect(days('2027-11-30', '2027-11-30')[0]).toBe('2028-02-28');
});

test('a goal that is out of time is offered one more month from today, three, and the end of the year', () => {
  const more = (today: string) => newLastDays(today).map((d) => d.day);
  expect(more('2027-07-01')).toEqual(['2027-07-31', '2027-09-30', '2027-12-31']);
  expect(more('2027-12-10')).toEqual(['2028-01-09', '2028-03-09', '2028-12-31']);
});

test('the tags the user has most come first, then the first ones of the groups they have none of', () => {
  expect(offeredTags([])).toEqual(['health', 'wellbeing', 'work', 'family']);
  expect(offeredTags(['reading', 'money', 'reading', 'mine'])).toEqual(['reading', 'money', 'mine', 'health']);
  expect(offeredTags(['a', 'b', 'c', 'd', 'e', 'e'])).toEqual(['e', 'a', 'b', 'c']);
});
