import { describe, expect, test } from 'vitest';
import { everyDay, logOf, picked, TestMetric, typed } from '../testing/metric';
import { readDays } from './reading';
import { judgeSlips } from './slips';

const TODAY = '2026-12-22';
/** Today's default "no" is a hint until the day is over (reading 1), so the streaks end yesterday. */
const YESTERDAY = '2026-12-21';

/** Sugary drinks, yes/no, "none at all" from 1 Nov; a day with nothing logged is a "no". */
function sugar(strict = false) {
  const m = new TestMetric();
  const v = m.version('2026-11-01', { type: 'bool', when_blank: 'default' });
  m.goal('2026-11-01', { direction: 'none', strict: strict ? 1 : 0 });
  return (slipDays: string[], extra: Parameters<typeof logOf>[0] = {}) => {
    const log = logOf({ ...Object.fromEntries(slipDays.map((d) => [d, typed(v, 1)])), ...extra });
    return judgeSlips(m.def, readDays(m.def, '2026-11-01', TODAY, log, TODAY), TODAY);
  };
}

describe('the slips rule', () => {
  test('two slips 6 days apart: the second breaks the streak; it ends the day before and restarts the day after', () => {
    const r = sugar()(['2026-12-01', '2026-12-07']);
    expect(r.breaks).toEqual(['2026-12-07']);
    expect(r.streaks).toEqual([
      { start: '2026-11-01', end: '2026-12-06', count: 36 }, // the first slip is a day inside it
      { start: '2026-12-08', end: YESTERDAY, count: 14 },
    ]);
    expect(r.current?.count).toBe(14);
    expect(r.best?.count).toBe(36);
    expect([r.lastSlip, r.daysSinceSlip]).toEqual(['2026-12-07', 15]);
  });

  test('two slips 7 days apart: no break', () => {
    const r = sugar()(['2026-12-01', '2026-12-08']);
    expect(r.breaks).toEqual([]);
    expect(r.slips).toEqual(['2026-12-01', '2026-12-08']);
    expect(r.current).toEqual({ start: '2026-11-01', end: YESTERDAY, count: 51 });
    expect(r.daysSinceSlip).toBe(14); // the time since the last slip always restarts
  });

  test("three slips within 30 days break it; within 31 days they don't", () => {
    expect(sugar()(['2026-11-01', '2026-11-15', '2026-11-30']).breaks).toEqual(['2026-11-30']);
    expect(sugar()(['2026-11-01', '2026-11-15', '2026-12-01']).breaks).toEqual([]);
  });

  test('strict: the first slip breaks it', () => {
    const r = sugar(true)(['2026-12-01']);
    expect(r.breaks).toEqual(['2026-12-01']);
    expect(r.streaks.map((s) => [s.start, s.end])).toEqual([
      ['2026-11-01', '2026-11-30'],
      ['2026-12-02', YESTERDAY],
    ]);
  });

  test('a slip from before the current streak still counts in the window', () => {
    const r = sugar()(['2026-12-01', '2026-12-04', '2026-12-08']);
    // 4 Dec is the second within 7 days and breaks; 8 Dec, with 4 Dec in its 7 days, breaks the new streak too.
    expect(r.breaks).toEqual(['2026-12-04', '2026-12-08']);
    expect(r.streaks.map((s) => [s.start, s.end])).toEqual([
      ['2026-11-01', '2026-12-03'],
      ['2026-12-05', '2026-12-07'],
      ['2026-12-09', YESTERDAY],
    ]);
  });

  test("paused and skipped days neither add nor break; an unanswered day ends it, today unanswered doesn't", () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { type: 'bool', required: 1 });
    m.goal('2026-12-14', { direction: 'none' });
    m.pause('2026-12-16', '2026-12-17');
    const left = ['2026-12-16', '2026-12-17', '2026-12-19']; // paused, paused, unanswered
    const no = everyDay('2026-12-14', 8, (day) => (left.includes(day) ? null : typed(v, 0)));
    const log = logOf({ ...no, '2026-12-18': { skipped: true } });
    const r = judgeSlips(m.def, readDays(m.def, '2026-12-14', TODAY, log, TODAY), TODAY);
    expect(r.streaks).toEqual([
      { start: '2026-12-14', end: '2026-12-15', count: 2 },
      { start: '2026-12-20', end: '2026-12-21', count: 2 }, // 19 Dec unanswered ended the first; today is open
    ]);
    expect(r.lastSlip).toBeNull();
  });

  test('on levels, a slip is a level above the "none" level in use that day', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-01', { type: 'level', required: 1 });
    const none = m.level('None', { retired_from: '2026-12-10' });
    const low = m.level('Low');
    m.level('High');
    m.goal('2026-12-01', { direction: 'none' });
    const log = logOf({
      ...everyDay('2026-12-01', 22, (day) => picked(v, day < '2026-12-10' ? none : low)),
      '2026-12-05': picked(v, low),
    });
    const r = judgeSlips(m.def, readDays(m.def, '2026-12-01', TODAY, log, TODAY), TODAY);
    // Low on 5 Dec was a slip; once "None" is retired, Low is the "none" level and no slip.
    expect(r.slips).toEqual(['2026-12-05']);
  });

  test('on an amount, a slip is any amount above 0', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-20', { unit: 'cigarettes', input: 'increment', increment: 1, when_blank: 'default' });
    m.goal('2026-12-20', { direction: 'none' });
    const log = logOf({ '2026-12-21': { taps: [{ amount: 1, version_id: v.id }] } });
    expect(judgeSlips(m.def, readDays(m.def, '2026-12-20', TODAY, log, TODAY), TODAY).slips).toEqual(['2026-12-21']);
  });
});
