import { describe, expect, test } from 'vitest';
import { logOf, picked, taps, TestMetric, typed } from '../testing/metric';
import { readDay, readDays, type Reading } from './reading';

const TODAY = '2026-12-22';
const read = (m: TestMetric, day: string, entries: Parameters<typeof logOf>[0] = {}) =>
  readDay(m.def, day, logOf(entries).get(day), TODAY);
const brief = (r: Reading) => [r.kind, r.value, r.counts];

describe("when nothing is logged (the spec's table)", () => {
  test('a required metric, any answer: unanswered, not counted', () => {
    for (const type of ['bool', 'number', 'scale', 'level'] as const) {
      const m = new TestMetric();
      m.version('2026-12-01', { type, required: 1, when_blank: 'default' });
      m.level('None');
      expect(brief(read(m, '2026-12-10'))).toEqual(['unanswered', null, false]);
    }
  });

  test('an optional yes/no: no', () => {
    const m = new TestMetric();
    m.version('2026-12-01', { type: 'bool', when_blank: 'default' });
    expect(brief(read(m, '2026-12-10'))).toEqual(['default', 0, true]);
  });

  test('an optional amount with +1: 0', () => {
    const m = new TestMetric();
    m.version('2026-12-01', { input: 'increment', increment: 1, when_blank: 'default' });
    expect(brief(read(m, '2026-12-10'))).toEqual(['default', 0, true]);
  });

  test('optional levels: the first level, or blank when the user picked that', () => {
    const m = new TestMetric();
    m.version('2026-12-01', { type: 'level', when_blank: 'default' });
    const none = m.level('None');
    m.level('Low');
    const r = read(m, '2026-12-10');
    expect(brief(r)).toEqual(['default', 0, true]);
    expect(r.level).toBe(none);
    const quality = new TestMetric();
    quality.version('2026-12-01', { type: 'level', when_blank: 'blank' });
    ['Bad', 'OK', 'Good'].forEach((name) => quality.level(name));
    expect(brief(read(quality, '2026-12-10'))).toEqual(['blank', null, false]);
  });

  test('the default level is the "none" level of its own day: retiring it or adding a lower one leaves past days alone', () => {
    const m = new TestMetric();
    m.version('2026-12-01', { type: 'level', when_blank: 'default' });
    const none = m.level('None', { retired_from: '2026-12-10' });
    const low = m.level('Low');
    const zero = m.level('Zero', { score: -1, from_day: '2026-12-15' });
    expect([read(m, '2026-12-09').level, read(m, '2026-12-10').level, read(m, '2026-12-15').level]).toEqual([
      none,
      low,
      zero,
    ]);
  });

  test('an optional typed amount: blank, or 0, or the last value, shown with its day and never counted', () => {
    const blank = new TestMetric();
    blank.version('2026-12-01', { unit: 'h' });
    expect(brief(read(blank, '2026-12-10'))).toEqual(['blank', null, false]);
    const zero = new TestMetric();
    zero.version('2026-12-01', { unit: 'h', when_blank: 'default', empty_value: 0 });
    expect(brief(read(zero, '2026-12-10'))).toEqual(['default', 0, true]);
    const weight = new TestMetric();
    const kg = weight.version('2026-12-01', { unit: 'kg', when_blank: 'last' });
    const days = readDays(weight.def, '2026-12-13', '2026-12-16', logOf({ '2026-12-14': typed(kg, 72) }), TODAY);
    expect(days.map(brief)).toEqual([
      ['blank', null, false],
      ['logged', 72, true],
      ['last', 72, false],
      ['last', 72, false],
    ]);
    expect(days[2]!.from).toBe('2026-12-14');
    // The last value is found before the range read, too.
    const later = readDays(weight.def, '2026-12-20', '2026-12-20', logOf({ '2026-12-14': typed(kg, 72) }), TODAY);
    expect([later[0]!.kind, later[0]!.from]).toEqual(['last', '2026-12-14']);
  });

  test('an optional rating: blank, since 0 can mean the worst possible day', () => {
    const m = new TestMetric();
    m.version('2026-12-01', { type: 'scale', min: 0, max: 10, when_blank: 'default' });
    expect(brief(read(m, '2026-12-10'))).toEqual(['blank', null, false]);
  });

  test('today, a default is a hint until the day is over; a value logged today counts at once', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-01', { type: 'bool', when_blank: 'default' });
    expect(brief(read(m, TODAY))).toEqual(['default', 0, false]);
    expect(brief(read(m, TODAY, { [TODAY]: typed(v, 1) }))).toEqual(['logged', 1, true]);
    expect(brief(read(m, '2026-12-23'))).toEqual(['later', null, false]);
  });

  test('paused and skipped days have no default; a value logged on one still counts', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-01', { type: 'bool', required: 1 });
    m.pause('2026-12-05', '2026-12-06');
    expect(read(m, '2026-12-05').kind).toBe('paused');
    expect(read(m, '2026-12-07', { '2026-12-07': { skipped: true } }).kind).toBe('skipped');
    expect(brief(read(m, '2026-12-06', { '2026-12-06': typed(v, 1) }))).toEqual(['logged', 1, true]);
  });

  test('a value logged before the first day counts alone: no default fills the days between', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-10', { type: 'bool', when_blank: 'default' });
    const days = readDays(m.def, '2026-12-07', '2026-12-10', logOf({ '2026-12-07': typed(v, 1) }), TODAY);
    expect(days.map(brief)).toEqual([
      ['logged', 1, true],
      ['before', null, false],
      ['before', null, false],
      ['default', 0, true],
    ]);
  });

  test('a version that starts in the past: its days follow its rule, values logged before it keep their own version', () => {
    const m = new TestMetric();
    const old = m.version('2026-11-01', { unit: 'h' });
    const now = m.version('2026-12-01', { unit: 'h', when_blank: 'default', empty_value: 0 });
    const log = logOf({ '2026-12-03': typed(old, 2) }); // logged before the new version was made
    const days = readDays(m.def, '2026-11-30', '2026-12-04', log, TODAY);
    expect(days.map(brief)).toEqual([
      ['blank', null, false],
      ['default', 0, true],
      ['default', 0, true],
      ['logged', 2, true],
      ['default', 0, true],
    ]);
    expect(days[3]!.version).toBe(old);
    expect(days[3]!.marks).toEqual([]); // same type and unit: no mark
    expect(days[4]!.version).toBe(now);
  });
});

describe('a logged value', () => {
  test('a level is read through its level, a yes/no as 1 or 0', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-01', { type: 'level' });
    m.level('None');
    const high = m.level('High', { score: 5 });
    const r = read(m, '2026-12-10', { '2026-12-10': picked(v, high) });
    expect([r.kind, r.value, r.level]).toEqual(['logged', 5, high]);
    const yes = new TestMetric();
    const b = yes.version('2026-12-01', { type: 'bool' });
    expect(read(yes, '2026-12-10', { '2026-12-10': typed(b, 0) }).value).toBe(0);
  });

  test('marks: out of the limits, a retired level, another type, unit or range', () => {
    const amount = new TestMetric();
    const v = amount.version('2026-12-01', { min: 0, max: 10 });
    expect(read(amount, '2026-12-10', { '2026-12-10': typed(v, 12) }).marks).toEqual(['out_of_range']);
    expect(read(amount, '2026-12-10', { '2026-12-10': typed(v, 10) }).marks).toEqual([]);

    const levels = new TestMetric();
    const lv = levels.version('2026-12-01', { type: 'level' });
    const gone = levels.level('Gone', { retired_from: '2026-12-15' });
    levels.level('Kept');
    expect(read(levels, '2026-12-10', { '2026-12-10': picked(lv, gone) }).marks).toEqual(['retired_level']);

    const unit = new TestMetric();
    const litres = unit.version('2026-12-01', { unit: 'L' });
    unit.version('2026-12-10', { unit: 'ml' });
    expect(read(unit, '2026-12-12', { '2026-12-12': typed(litres, 2) }).marks).toEqual(['other_version']);

    const range = new TestMetric();
    const five = range.version('2026-12-01', { type: 'scale', min: 0, max: 5 });
    range.version('2026-12-10', { type: 'scale', min: 0, max: 10 });
    expect(read(range, '2026-12-12', { '2026-12-12': typed(five, 4) }).marks).toEqual(['other_version']);
  });

  test('typed or +1, required and what shows when nothing is logged never cause a mark', () => {
    const m = new TestMetric();
    const old = m.version('2026-12-01', { unit: 'cups' });
    m.version('2026-12-10', { unit: 'cups', input: 'increment', required: 1, when_blank: 'default' });
    expect(read(m, '2026-12-12', { '2026-12-12': typed(old, 2) }).marks).toEqual([]);
  });

  test('a value under a version replaced the same day is read with that version, and its mark', () => {
    const m = new TestMetric();
    const replaced = m.version('2026-12-22', { type: 'number', unit: 'h' });
    m.version('2026-12-22', { type: 'bool' });
    const r = read(m, TODAY, { [TODAY]: typed(replaced, 3) });
    expect([r.kind, r.value, r.version]).toEqual(['logged', 3, replaced]);
    expect(r.marks).toEqual(['other_version']);
  });
});

describe("what can't be read (a damaged sync or file): logged, never counted, marked", () => {
  const unreadable = ['logged', null, false, ['unreadable']];
  const look = (r: Reading) => [r.kind, r.value, r.counts, r.marks];

  test('a version the metric doesn’t have, a number that isn’t one, or a tap of either: the whole day', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-01', { min: 0, max: 10 });
    const other = new TestMetric().version('2026-12-01');
    const on = (entry: Parameters<typeof logOf>[0][string]) => look(read(m, '2026-12-10', { '2026-12-10': entry }));
    expect(on(typed(other, 3))).toEqual(unreadable);
    expect(on(typed(v, NaN))).toEqual(unreadable);
    expect(on(typed(v, Infinity))).toEqual(unreadable);
    expect(on({ value: null, level_id: null, version_id: v.id })).toEqual(unreadable);
    expect(on({ taps: taps(other, 1) })).toEqual(unreadable);
    // One bad tap: a total that left it out would be wrong, so nothing of the day is counted.
    expect(on({ value: typed(v, 2), taps: [...taps(v, 1), ...taps(v, NaN)] })).toEqual(unreadable);
  });

  test('a level the metric doesn’t have: read with its own version', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-01', { type: 'level' });
    m.level('None');
    m.level('Low');
    const r = read(m, '2026-12-10', { '2026-12-10': { value: null, level_id: 'no-such-level', version_id: v.id } });
    expect(look(r)).toEqual(unreadable);
    expect(r.version).toBe(v);
  });

  test('a deleted row is not there at all; after an unreadable day, no earlier value is kept', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-01', { when_blank: 'last' });
    const other = new TestMetric().version('2026-12-01');
    const gone = { ...typed(other, 3), deleted_at: '2026-12-11T00:00:00.000Z' };
    expect(read(m, '2026-12-10', { '2026-12-10': gone }).kind).toBe('blank');
    const log = logOf({ '2026-12-05': typed(v, 4), '2026-12-06': typed(other, 9) });
    expect(readDays(m.def, '2026-12-05', '2026-12-07', log, TODAY).map(brief)).toEqual([
      ['logged', 4, true],
      ['logged', null, false],
      ['blank', null, false],
    ]);
  });
});

describe("a day's total, typed and +1", () => {
  test('3 taps, then a typed 5 (which takes the taps away), then +1 again: 5, then 6', () => {
    const m = new TestMetric();
    const plusOne = m.version('2026-12-01', { unit: 'cups', input: 'increment', increment: 1 });
    const three = taps(plusOne, 1, 1, 1);
    expect(read(m, '2026-12-10', { '2026-12-10': { taps: three } }).value).toBe(3);
    // Typing 5 replaces the day's taps: saveValues soft-deletes them in the same transaction.
    const typedVersion = m.version('2026-12-10', { unit: 'cups' });
    const gone = three.map((t) => ({ ...t, deleted_at: '2026-12-10T20:00:00.000Z' }));
    const five = typed(typedVersion, 5);
    expect(read(m, '2026-12-10', { '2026-12-10': { value: five, taps: gone } }).value).toBe(5);
    const back = m.version('2026-12-10', { unit: 'cups', input: 'increment', increment: 1 });
    expect(read(m, '2026-12-10', { '2026-12-10': { value: five, taps: gone } }).value).toBe(5);
    const one = taps(back, 1);
    expect(read(m, '2026-12-10', { '2026-12-10': { value: five, taps: [...gone, ...one] } }).value).toBe(6);
  });

  test('from typed to +1 on a day with a value, the taps add to it; hand corrections count, too', () => {
    const m = new TestMetric();
    const before = m.version('2026-12-01', { unit: 'cups' });
    const plusOne = m.version('2026-12-10', { unit: 'cups', input: 'increment', increment: 1 });
    const entry = { value: typed(before, 2), taps: taps(plusOne, 1, 1, -1) };
    const r = read(m, '2026-12-10', { '2026-12-10': entry });
    expect([r.value, r.version, r.marks]).toEqual([3, before, []]);
  });

  test('values of another unit are never added', () => {
    const m = new TestMetric();
    const litres = m.version('2026-12-01', { unit: 'L', input: 'increment', increment: 1 });
    const ml = m.version('2026-12-10', { unit: 'ml', input: 'increment', increment: 250 });
    const entry = { taps: [...taps(litres, 1), ...taps(ml, 250, 250)] };
    const r = read(m, '2026-12-10', { '2026-12-10': entry });
    expect([r.value, r.version, r.marks]).toEqual([500, ml, []]);
    const typedLitres = read(m, '2026-12-10', { '2026-12-10': { value: typed(litres, 2), taps: taps(ml, 250) } });
    expect([typedLitres.value, typedLitres.marks]).toEqual([2, ['other_version']]);
  });
});
