// Records are computed only from logged days. Each test builds a small series by hand with a known answer.
// Run with:  node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { bestPeriod, extremeDay, metricRecords, mostFrequent, seriesOf, spanText, steadiestWeek, streaksOf, weekRuns } from '../static/js/records.js';
import { addDays } from '../static/js/util.js';

const START = '2026-11-02'; // a Monday
/** A series from START: one item per day; `undefined` = nothing logged that day. */
const ser = (values, start = START) => values.map((v, i) => ({ day: addDays(start, i), v }));
const day = (i) => addDays(START, i);
const T = true, F = false, _ = undefined;

test('a streak is broken by a day that was not logged, and the most recent of equal streaks wins', () => {
  const s = streaksOf(ser([T, T, F, T, T, T, _, T, T, T]), (v) => v === true, false);
  assert.deepEqual(s.longest, { from: day(7), to: day(9), len: 3, ties: 2 });
  assert.deepEqual(s.current, { from: day(7), to: day(9), len: 3, throughYesterday: false });
  const gap = streaksOf(ser([T, _, T]), (v) => v === true, false);
  assert.equal(gap.longest.len, 1);
  assert.equal(gap.longest.ties, 2);
});

test('today, while not logged yet, does not end the current streak', () => {
  const open = streaksOf(ser([F, T, T, T, _]), (v) => v === true, true);
  assert.equal(open.current.len, 3);
  assert.equal(open.current.throughYesterday, true);
  const closed = streaksOf(ser([F, T, T, T, _]), (v) => v === true, false);
  assert.equal(closed.current.len, 0); // without the open-today rule the gap ends it
  const nothing = streaksOf(ser([T, F, _]), (v) => v === true, true);
  assert.equal(nothing.current.len, 0);
});

test('the most in a week uses calendar weeks, Monday to Sunday, never a window across two of them', () => {
  // Thu-Sun of week 1 and Mon-Wed of week 2 make 7 days in a row, but no calendar week holds more than 4
  const w = bestPeriod(ser([0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]), 'week', 'sum', 'high');
  assert.equal(w.value, 4);
  assert.equal(w.from, day(0)); // Monday 2 Nov
  assert.equal(w.to, day(6));   // Sunday 8 Nov
  assert.equal(w.ties, 1);
  // equal weeks: the most recent is shown, with how many weeks reached it
  const tie = bestPeriod(ser([1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), 'week', 'sum', 'high');
  assert.equal(tie.value, 2);
  assert.equal(tie.ties, 2);
  assert.equal(tie.from, day(7));
});

test('a week that starts in one month and ends in the next is one week', () => {
  const w = bestPeriod(ser([1, 1, 1, 1, 1, 1, 1], '2026-11-30'), 'week', 'sum', 'high'); // Mon 30 Nov - Sun 6 Dec
  assert.equal(w.value, 7);
  assert.equal(w.from, '2026-11-30');
  assert.equal(w.to, '2026-12-06');
});

test('a partial first week counts only the days it has', () => {
  // the series starts on a Thursday: that week has 4 days
  const w = bestPeriod(ser([2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1], '2026-11-05'), 'week', 'sum', 'high');
  assert.equal(w.value, 8);
  assert.equal(w.from, '2026-11-05');
  assert.equal(w.size, 4);
});

test('a week average needs enough logged days, and unlogged days never count as zero', () => {
  // a week with only 4 logged: no average at all with the 5-day minimum
  assert.equal(bestPeriod(ser([8, _, 8, _, 8, _, 8]), 'week', 'mean', 'high', 5), null);
  // 5 logged of 7: averaged over the 5, not the 7
  const w = bestPeriod(ser([8, _, 6, 7, _, 9, 5]), 'week', 'mean', 'high', 5);
  assert.equal(w.value, 7);
  assert.equal(w.logged, 5);
});

test('lowest averages and calendar months', () => {
  const vals = [];
  for (let i = 0; i < 29; i++) vals.push(i < 14 ? 7 : 5); // 2-15 Nov at 7, 16-30 Nov at 5
  const low = bestPeriod(ser(vals), 'week', 'mean', 'low', 5);
  assert.equal(low.value, 5);
  assert.equal(low.from, day(21)); // the most recent full week at 5: Mon 23 - Sun 29 Nov
  assert.equal(low.to, day(27));
  const month = bestPeriod(ser([3, 4, 5], '2026-10-30'), 'month', 'sum', 'high'); // 30, 31 Oct | 1 Nov
  assert.equal(month.key, '2026-10');
  assert.equal(month.value, 7);
});

test('the highest and lowest single day, with ties', () => {
  const s = ser([5, 7, _, 7, 3]);
  assert.deepEqual(extremeDay(s, 'high'), { value: 7, day: day(3), ties: 2 });
  assert.deepEqual(extremeDay(s, 'low'), { value: 3, day: day(4), ties: 1 });
});

test('the most frequent value needs to come up more than once', () => {
  assert.deepEqual(mostFrequent(ser([7, 7.5, 7, 7.5, 6])), { values: [7, 7.5], count: 2 });
  assert.equal(mostFrequent(ser([1, 2, 3])), null);
});

test('the steadiest week is the one whose values spread least, with at least 5 logged', () => {
  // week 1: 6..8, week 2: all 7 except one 7.5, week 3: only 3 logged (too few)
  const s = ser([6, 8, 6, 8, 7, 7, 7, 7, 7, 7, 7.5, 7, _, _, 2, 9, 5, _, _, _, _]);
  const w = steadiestWeek(s);
  assert.equal(w.from, day(7));
  assert.equal(w.lo, 7);
  assert.equal(w.hi, 7.5);
});

test('weeks in a row meeting a goal: an empty week ends the run, the open week only counts once met', () => {
  const yes = (n, logged = 7) => Array.from({ length: 7 }, (_x, i) => (i < logged ? i < n : undefined));
  // weeks of 2 Nov .. 30 Nov: met, met, missed, met, (week of 30 Nov: open, 1 so far)
  const s = ser([...yes(3), ...yes(4), ...yes(1), ...yes(3), ...yes(1, 2)]);
  const today = day(29); // Tuesday 1 Dec
  const r = weekRuns(s, (total) => total >= 3, today);
  assert.equal(r.longest.len, 2);
  assert.equal(r.longest.from, day(0));
  assert.equal(r.longest.to, day(13));
  assert.equal(r.current.len, 1); // the open week, not met yet, neither ends nor extends it
  const empty = ser([...yes(3), ..._week(), ...yes(3)]);
  assert.equal(weekRuns(empty, (t) => t >= 3, null).longest.len, 1);
});
function _week() { return Array(7).fill(undefined); }

test('dates read naturally', () => {
  assert.equal(spanText('2026-11-03', '2026-11-03'), '3 Nov 2026');
  assert.equal(spanText('2026-11-03', '2026-11-09'), '3–9 Nov 2026');
  assert.equal(spanText('2026-10-28', '2026-11-03'), '28 Oct – 3 Nov 2026');
  assert.equal(spanText('2026-12-28', '2027-01-03'), '28 Dec 2026 – 3 Jan 2027');
});

test('a habit with a weekly goal gets its streaks, best week, best month and goal weeks', () => {
  const gym = { key: 'gym', label: 'Gym', type: 'bool', stat: 'count', goal: { per: 'week', floor: 3, target: 5 } };
  const s = seriesOf(day(0), day(10), (d) => ({ [day(0)]: true, [day(1)]: true, [day(2)]: true, [day(3)]: false, [day(8)]: true, [day(9)]: true })[d]);
  const rows = metricRecords(gym, s, true); // day 10 is "today", not logged yet
  const by = Object.fromEntries(rows.map((r) => [r.label, r]));
  assert.equal(by['Days in a row'].value, 'now 2 · best 3');
  assert.match(by['Days in a row'].when, /^best: 2–4 Nov 2026/);
  assert.match(by['Days in a row'].when, /through yesterday/);
  assert.equal(by['Most in a week'].value, '3 days');
  assert.equal(by['Most in a week'].when, '2–8 Nov 2026');
  assert.equal(by['Most in a month'].value, '5 days');
  assert.equal(by['Weeks in a row at the floor (3+)'].value, 'now 1 · best 1');
});

test('ratings without a goal say highest and lowest, never best and worst', () => {
  const mood = { key: 'happy', label: 'Happy', type: 'scale', min: 1, max: 10, step: 0.25, stat: 'avg' };
  const rows = metricRecords(mood, ser([6, 7, 7, 8, 5, 7, 6.5]), false).map((r) => r.label);
  assert.ok(rows.includes('Highest day') && rows.includes('Lowest day'));
  assert.ok(!rows.some((l) => /best|worst/i.test(l)));
  const screen = { key: 'screen', label: 'Screen', type: 'number', unit: 'h', timeFormat: 'hm', stat: 'avg', goal: { target: 4, lowerIsBetter: true } };
  const sr = metricRecords(screen, ser([3.5, 4.5, 3, 3.75, 5, 3.25, 3.5]), false);
  const lowest = sr.find((r) => r.label === 'Best day'); // lower is better: the best day is the lowest
  assert.equal(lowest.value, '3 h');
  assert.ok(sr.some((r) => r.label === 'Days in a row within 4 h' && r.value === '2 days'));
});

test('a level metric (alcohol) counts days with any, and splits them by level', () => {
  const alcohol = { key: 'alcohol', label: 'Alcohol', type: 'level', levels: ['None', 'Low', 'Moderate', 'High'], stat: 'count', plainCount: true };
  const rows = metricRecords(alcohol, ser([0, 2, 0, 0, 1, 3, 0, 0, 0, 2]), false);
  const by = Object.fromEntries(rows.map((r) => [r.label, r]));
  assert.equal(by['Days in a row without'].value, '3 days');
  assert.equal(by['Most in a week'].value, '3 days');   // Mon 2 - Sun 8 Nov: three days with any
  assert.equal(by['Most in a month'].value, '4 days');
  assert.equal(by['Last time'].when, 'Moderate');
  assert.equal(by['Days by level'].value, '1 low · 2 moderate · 1 high');
});

test('sums and averages get calendar weeks and months, not rolling 7 or 30 days', () => {
  const coffee = { key: 'coffee', label: 'Coffee', type: 'number', stat: 'sum' };
  const labels = metricRecords(coffee, ser(Array.from({ length: 40 }, () => 2)), false).map((r) => r.label);
  assert.ok(labels.includes('Most in a week') && labels.includes('Most in a month'));
  assert.ok(!labels.some((l) => /any 7|any 30|7-day|30-day/.test(l)));
  const steps = { key: 'steps', label: 'Steps', type: 'number', stat: 'avg', goal: { target: 4500 } };
  const sr = metricRecords(steps, ser([5000, 6000, 4000, 4500, 7000, 3000, 5500, 4000, 4000, 4000, 4000, 4000]), false);
  const best = sr.find((r) => r.label === 'Best week (average)');
  assert.equal(best.value, '5,000');
  assert.match(best.when, /^2–8 Nov 2026 · 7 of 7 logged/);
  assert.ok(sr.some((r) => r.label === 'Days in a row at 4,500 or more'));
});
