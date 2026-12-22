import { describe, expect, test } from 'vitest';
import { TestMetric, logOf, typed } from '../testing/metric';
import {
  firstDay,
  goalOn,
  levelById,
  noneLevelOn,
  otherMeasure,
  pausedOn,
  presentationReach,
  sameMeasurement,
  segmentOf,
  segments,
  versionById,
  versionOn,
} from './defs';
import { goalValue } from './goals';
import { readDay } from './reading';

describe('what is in force on a day', () => {
  test('every version from its first day to the day before the next one, the first one before the first day', () => {
    const m = new TestMetric();
    const v1 = m.version('2026-11-01', { unit: 'L' });
    const v2 = m.version('2026-12-01', { unit: 'L', input: 'increment' });
    expect(firstDay(m.def)).toBe('2026-11-01');
    expect(versionOn(m.def, '2026-10-31')).toBe(v1); // a value logged before the first day is stored under it
    expect(versionOn(m.def, '2026-11-01')).toBe(v1);
    expect(versionOn(m.def, '2026-11-30')).toBe(v1);
    expect(versionOn(m.def, '2026-12-01')).toBe(v2);
    expect(versionOn(m.def, '2027-06-01')).toBe(v2);
  });

  test('a version replaced on its own day is deleted, out of force, and still readable by its id', () => {
    const m = new TestMetric();
    const replaced = m.version('2026-12-01', { type: 'number' });
    const now = m.version('2026-12-01', { type: 'bool' });
    expect(replaced.deleted_at).not.toBeNull();
    expect(versionOn(m.def, '2026-12-01')).toBe(now);
    expect(versionById(m.def, replaced.id)).toBe(replaced);
  });

  test('every goal from its first day to the day before the next row; a row with no target ends it', () => {
    const m = new TestMetric();
    m.version('2026-11-01');
    const g1 = m.goal('2026-11-10', { target: 2 });
    const g2 = m.goal('2026-11-20', { target: 3 });
    m.goal('2026-12-01', { target: null }); // ends the goal
    const g3 = m.goal('2026-12-10', { direction: 'none' });
    expect(goalOn(m.def, '2026-11-09')).toBeNull();
    expect(goalOn(m.def, '2026-11-10')).toBe(g1);
    expect(goalOn(m.def, '2026-11-19')).toBe(g1);
    expect(goalOn(m.def, '2026-11-20')).toBe(g2);
    expect(goalOn(m.def, '2026-11-30')).toBe(g2);
    expect(goalOn(m.def, '2026-12-01')).toBeNull();
    expect(goalOn(m.def, '2026-12-09')).toBeNull();
    expect(goalOn(m.def, '2026-12-10')).toBe(g3); // "none at all" has no target and is a goal
  });

  test('a goal replaced on its own day is out of force', () => {
    const m = new TestMetric();
    m.version('2026-11-01');
    m.goal('2026-12-01', { target: 2 });
    const now = m.goal('2026-12-01', { target: 4 });
    expect(goalOn(m.def, '2026-12-01')).toBe(now);
  });

  test('a pause covers its first and last day; an open one every day from its start', () => {
    const m = new TestMetric();
    m.version('2026-11-01');
    m.pause('2026-11-10', '2026-11-12');
    m.pause('2026-12-01', null);
    expect(['2026-11-09', '2026-11-10', '2026-11-12', '2026-11-13'].map((d) => pausedOn(m.def, d))).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(pausedOn(m.def, '2026-11-30')).toBe(false);
    expect(pausedOn(m.def, '2027-03-01')).toBe(true);
  });
});

describe('the "none" level', () => {
  test('is the lowest score in use that day: retiring "None" and adding a lower level later leave past days alone', () => {
    const m = new TestMetric();
    m.version('2026-11-01', { type: 'level' });
    const none = m.level('None', { score: 0, retired_from: '2026-12-01' });
    const low = m.level('Low', { score: 1 });
    m.level('High', { score: 2 });
    const zero = m.level('Zero', { score: -1, from_day: '2026-12-15' });
    expect(noneLevelOn(m.def, '2026-11-30')).toBe(none);
    expect(noneLevelOn(m.def, '2026-12-01')).toBe(low);
    expect(noneLevelOn(m.def, '2026-12-14')).toBe(low);
    expect(noneLevelOn(m.def, '2026-12-15')).toBe(zero);
    expect(levelById(m.def, none.id)).toBe(none); // a logged level keeps its level
  });
});

describe('measuring the same way', () => {
  test('is the same type and unit: typed or +1, required, the default and a range are not', () => {
    const m = new TestMetric();
    const litres = m.version('2026-11-01', { unit: 'L' });
    const tapped = m.version('2026-11-10', { unit: 'L', input: 'increment', required: 1, when_blank: 'default' });
    const ml = m.version('2026-12-01', { unit: 'ml' });
    expect(sameMeasurement(litres, tapped)).toBe(true);
    expect(otherMeasure(litres, tapped)).toBe(false);
    expect(sameMeasurement(tapped, ml)).toBe(false);
    expect(otherMeasure(litres, ml)).toBe(true);
    const r = new TestMetric();
    const five = r.version('2026-11-01', { type: 'scale', min: 0, max: 5 });
    const ten = r.version('2026-12-01', { type: 'scale', min: 0, max: 10 });
    expect(sameMeasurement(five, ten)).toBe(true); // averages go on, by percentage
    expect(otherMeasure(five, ten)).toBe(true); // but a value of the old range gets a mark
  });

  test('with two units, an edit of the spelling or the limits reaches one only, and the averages split', () => {
    const m = new TestMetric();
    const v1 = m.version('2026-10-01', { unit: 'L' });
    const v2 = m.version('2026-11-01', { unit: 'L', input: 'increment' });
    const v3 = m.version('2026-12-01', { unit: 'ml' });
    const v4 = m.version('2026-12-10', { unit: 'ml', required: 1 });
    expect(presentationReach(m.def, v4)).toEqual([v3, v4]);
    expect(presentationReach(m.def, v2)).toEqual([v1, v2]);
    expect(segments(m.def)).toEqual([
      { from: '2026-10-01', to: '2026-11-30', versions: [v1, v2] },
      { from: '2026-12-01', to: null, versions: [v3, v4] },
    ]);
    expect(segmentOf(m.def, v2)?.from).toBe('2026-10-01');
    expect(segmentOf(m.def, v4)?.from).toBe('2026-12-01');
  });

  test('an edit of the spelling reaches a version replaced on its own day, so its values still count', () => {
    const m = new TestMetric();
    m.version('2026-11-01', { unit: 'L' });
    const replaced = m.version('2026-12-01', { unit: 'ml' });
    const now = m.version('2026-12-01', { unit: 'ml', required: 1 }); // a second change on the same day
    const log = logOf({ '2026-12-02': typed(replaced, 250) }); // logged between the two changes
    const reach = presentationReach(m.def, now);
    expect(reach).toEqual([replaced, now]);
    for (const v of reach) v.unit = 'millilitres'; // what the editor writes: "ml" was the same unit, spelt short
    const r = readDay(m.def, '2026-12-02', log.get('2026-12-02'), '2026-12-10');
    expect(r.marks).toEqual([]);
    expect(goalValue(r, now)).toBe(250);
  });
});
