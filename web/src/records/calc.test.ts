// The records' numbers are computed only from logged days. Each test builds a small series by hand with a known
// answer. Run with:  npm test  (in web/).
import { expect, test } from 'vitest';
import { bestPeriod, extremeDay, mostFrequent, steadiestWeek, streaksOf, weekRuns, type Series } from './calc';
import { day, present, ser } from './fixtures';

const T = true,
  F = false,
  _ = undefined;

test('a streak is broken by a day that was not logged, and the most recent of equal streaks wins', () => {
  const s = streaksOf(ser([T, T, F, T, T, T, _, T, T, T]), (v) => v === true, false);
  expect(s.longest).toStrictEqual({ from: day(7), to: day(9), len: 3, ties: 2 });
  expect(s.current).toStrictEqual({ from: day(7), to: day(9), len: 3, throughYesterday: false });
  const gap = streaksOf(ser([T, _, T]), (v) => v === true, false);
  expect(present(gap.longest).len).toBe(1);
  expect(present(gap.longest).ties).toBe(2);
});

test('today, while not logged yet, does not end the current streak', () => {
  const open = streaksOf(ser([F, T, T, T, _]), (v) => v === true, true);
  expect(open.current.len).toBe(3);
  expect(open.current.throughYesterday).toBe(true);
  const closed = streaksOf(ser([F, T, T, T, _]), (v) => v === true, false);
  expect(closed.current.len).toBe(0); // without the open-today rule the gap ends it
  const nothing = streaksOf(ser([T, F, _]), (v) => v === true, true);
  expect(nothing.current.len).toBe(0);
});

test('the most in a week uses calendar weeks, Monday to Sunday, never a window across two of them', () => {
  // Thu-Sun of week 1 and Mon-Wed of week 2 make 7 days in a row, but no calendar week holds more than 4
  const w = present(bestPeriod(ser([0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]), 'week', 'sum', 'high'));
  expect(w.value).toBe(4);
  expect(w.from).toBe(day(0)); // Monday 2 Nov
  expect(w.to).toBe(day(6)); // Sunday 8 Nov
  expect(w.ties).toBe(1);
  // equal weeks: the most recent is shown, with how many weeks reached it
  const tie = present(bestPeriod(ser([1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), 'week', 'sum', 'high'));
  expect(tie.value).toBe(2);
  expect(tie.ties).toBe(2);
  expect(tie.from).toBe(day(7));
});

test('with weeks starting on Sunday, a week runs Sunday to Saturday', () => {
  // 2 Nov 2026 is a Monday: Sunday-start weeks are 1-7 Nov (day 0..5 here) and 8-14 Nov (day 6..12)
  const s = ser([0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]);
  const w = present(bestPeriod(s, 'week', 'sum', 'high', 1, 'sunday'));
  expect(w.value).toBe(4); // Sun 8 to Wed 11 Nov; Thu to Sat of the week before hold 3
  expect(w.from).toBe(day(6)); // Sunday 8 Nov
  expect(w.to).toBe(day(12)); // Saturday 14 Nov
  expect(w.key).toBe('2026-11-08');
  // the open week of a weekly goal is the one holding today, Sunday to Saturday
  const yes = [T, T, T, F, F, F, T, T, T]; // Mon 2 .. Tue 10 Nov
  const r = weekRuns(ser(yes), (total) => total >= 3, day(8), 'sunday'); // today Tue 10 Nov
  expect(r.current.len).toBe(2); // 1-7 Nov met (3 of the days here), 8-14 Nov met by Tuesday
  expect(present(r.longest).from).toBe(day(0));
  expect(present(r.longest).to).toBe(day(8));
});

test('a week that starts in one month and ends in the next is one week', () => {
  const w = present(bestPeriod(ser([1, 1, 1, 1, 1, 1, 1], '2026-11-30'), 'week', 'sum', 'high')); // Mon 30 Nov - Sun 6 Dec
  expect(w.value).toBe(7);
  expect(w.from).toBe('2026-11-30');
  expect(w.to).toBe('2026-12-06');
});

test('a partial first week counts only the days it has', () => {
  // the series starts on a Thursday: that week has 4 days
  const w = present(bestPeriod(ser([2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1], '2026-11-05'), 'week', 'sum', 'high'));
  expect(w.value).toBe(8);
  expect(w.from).toBe('2026-11-05');
  expect(w.size).toBe(4);
});

test('a week average needs enough logged days, and unlogged days never count as zero', () => {
  // a week with only 4 logged: no average at all with the 5-day minimum
  expect(bestPeriod(ser([8, _, 8, _, 8, _, 8]), 'week', 'mean', 'high', 5)).toBe(null);
  // 5 logged of 7: averaged over the 5, not the 7
  const w = present(bestPeriod(ser([8, _, 6, 7, _, 9, 5]), 'week', 'mean', 'high', 5));
  expect(w.value).toBe(7);
  expect(w.logged).toBe(5);
});

test('lowest averages and calendar months', () => {
  const vals = [];
  for (let i = 0; i < 29; i++) vals.push(i < 14 ? 7 : 5); // 2-15 Nov at 7, 16-30 Nov at 5
  const low = present(bestPeriod(ser(vals), 'week', 'mean', 'low', 5));
  expect(low.value).toBe(5);
  expect(low.from).toBe(day(21)); // the most recent full week at 5: Mon 23 - Sun 29 Nov
  expect(low.to).toBe(day(27));
  const month = present(bestPeriod(ser([3, 4, 5], '2026-10-30'), 'month', 'sum', 'high')); // 30, 31 Oct | 1 Nov
  expect(month.key).toBe('2026-10');
  expect(month.value).toBe(7);
});

test('the highest and lowest single day, with ties', () => {
  const s = ser([5, 7, _, 7, 3]);
  expect(extremeDay(s, 'high')).toStrictEqual({ value: 7, day: day(3), ties: 2 });
  expect(extremeDay(s, 'low')).toStrictEqual({ value: 3, day: day(4), ties: 1 });
});

test('the most frequent value needs to come up more than once', () => {
  expect(mostFrequent(ser([7, 7.5, 7, 7.5, 6]) as Series<number>)).toStrictEqual({ values: [7, 7.5], count: 2 });
  expect(mostFrequent(ser([1, 2, 3]) as Series<number>)).toBe(null);
});

test('the steadiest week is the one whose values spread least, with at least 5 logged', () => {
  // week 1: 6..8, week 2: all 7 except one 7.5, week 3: only 3 logged (too few)
  const s = ser([6, 8, 6, 8, 7, 7, 7, 7, 7, 7, 7.5, 7, _, _, 2, 9, 5, _, _, _, _]);
  const w = present(steadiestWeek(s));
  expect(w.from).toBe(day(7));
  expect(w.lo).toBe(7);
  expect(w.hi).toBe(7.5);
});

test('weeks in a row meeting a goal: an empty week ends the run, the open week only counts once met', () => {
  const yes = (n: number, logged = 7) => Array.from({ length: 7 }, (_x, i) => (i < logged ? i < n : undefined));
  // weeks of 2 Nov .. 30 Nov: met, met, missed, met, (week of 30 Nov: open, 1 so far)
  const s = ser([...yes(3), ...yes(4), ...yes(1), ...yes(3), ...yes(1, 2)]);
  const today = day(29); // Tuesday 1 Dec
  const r = weekRuns(s, (total) => total >= 3, today);
  expect(present(r.longest).len).toBe(2);
  expect(present(r.longest).from).toBe(day(0));
  expect(present(r.longest).to).toBe(day(13));
  expect(r.current.len).toBe(1); // the open week, not met yet, neither ends nor extends it
  const empty = ser([...yes(3), ..._week(), ...yes(3)]);
  expect(present(weekRuns(empty, (t) => t >= 3, null).longest).len).toBe(1);
});
function _week() {
  return Array(7).fill(undefined);
}
