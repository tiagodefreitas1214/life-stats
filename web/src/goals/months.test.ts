// What each month of a goal's term added, the ones still to come, the years when the months don't fit, and the way a value has
// gone, as shares of its drawing.
import { describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { YearGoalRow } from '../model/types';
import { randomYearGoal, yearGoal } from '../testing/yearGoals';
import { sumUnits } from './done';
import { addedOver, valueLine } from './months';

const TODAY = '2027-04-10';
const saving = (over: Partial<YearGoalRow> = {}, written: [string, number][] = []) =>
  yearGoal('sum', { target: 500, last_day: '2027-06-30', ...over }, written);
const said = (def: Parameters<typeof addedOver>[0], today = TODAY, fit = 99) =>
  addedOver(def, today, fit)?.all.map((a) => `${a.first} ${a.added}`);

describe('month by month', () => {
  test('each month of the term, one with nothing too, and the ones to come', () => {
    const def = saving({}, [['2027-01-05', 100], ['2027-01-20', 50], ['2027-03-02', -30]]); // prettier-ignore
    expect(said(def)).toEqual([
      '2027-01-01 150',
      '2027-02-01 0',
      '2027-03-01 -30',
      '2027-04-01 0',
      '2027-05-01 null',
      '2027-06-01 null',
    ]);
  });

  test('up to today with no last day; up to its end once it is over; up to the day it was abandoned', () => {
    const written: [string, number][] = [['2027-02-05', 100]];
    expect(said(saving({ last_day: null }, written))).toHaveLength(4);
    expect(said(saving({}, written), '2027-12-01')).toHaveLength(6);
    expect(said(saving({ abandoned_on: '2027-03-15' }, written))).toEqual([
      '2027-01-01 0',
      '2027-02-01 100',
      '2027-03-01 0',
    ]);
  });

  test('by year where the months are too many, their halves of a cent whole', () => {
    const def = saving({ last_day: '2029-06-30', decimals: 2 }, [
      ['2027-01-05', 0.1],
      ['2027-03-05', 0.2],
      ['2028-02-01', 5],
    ]);
    expect(addedOver(def, '2028-03-01', 30)!.by).toBe('month');
    expect(addedOver(def, '2028-03-01', 29)).toEqual({
      by: 'year',
      all: [
        { first: '2027-01-01', added: 0.3 },
        { first: '2028-01-01', added: 5 },
        { first: '2029-01-01', added: null },
      ],
    });
  });

  test('a checklist counts what was ticked', () => {
    const def = yearGoal('checklist', { last_day: '2027-04-30' }, [['Oslo', '2027-02-01'], ['Faro', '2027-02-09'], ['Cork', null]]); // prettier-ignore
    expect(said(def)).toEqual(['2027-01-01 0', '2027-02-01 2', '2027-03-01 0', '2027-04-01 0']);
  });

  test('nothing to draw: nothing written, a single month, before it starts, and a kind that doesn’t add up', () => {
    expect(addedOver(saving(), TODAY, 99)).toBeNull();
    expect(addedOver(saving({ last_day: '2027-01-31' }, [['2027-01-05', 1]]), TODAY, 99)).toBeNull();
    expect(addedOver(saving({}, [['2027-01-05', 1]]), '2026-12-01', 99)).toBeNull();
    expect(addedOver(yearGoal('average', { target: 8 }, [['2027-02-01', 7]]), TODAY, 99)).toBeNull();
  });
});

describe('the way of a value', () => {
  const weight = (over: Partial<YearGoalRow> = {}, written: [string, number][] = []) =>
    yearGoal('value', { target: 75, start_value: 82, direction: 'down', counts: 'end', last_day: '2027-04-11', ...over }, written); // prettier-ignore

  test('from its start on the first day, over the whole term, with the number to reach', () => {
    const line = valueLine(weight({}, [['2027-02-20', 78]]), TODAY)!;
    expect(line.points.map((p) => p.x)).toEqual([0, 0.5]);
    expect(line.points[0]!.y).toBeGreaterThan(line.points[1]!.y);
    expect(line.asked).toBeLessThan(line.points[1]!.y);
    expect([line.from, line.to]).toEqual(['2027-01-01', '2027-04-11']);
  });

  test('with no last day it goes up to today, and with one value and no start there is nothing to join', () => {
    expect(valueLine(weight({ last_day: null, counts: 'any' }, [['2027-02-20', 78]]), TODAY)!.to).toBe(TODAY);
    expect(valueLine(weight({ start_value: null }, [['2027-02-20', 78]]), TODAY)).toBeNull();
    expect(valueLine(weight(), TODAY)).toBeNull();
  });

  test('all the same number is a flat line in the middle', () => {
    const line = valueLine(weight({ target: 80, start_value: null, direction: 'up' }, [['2027-02-01', 80], ['2027-03-01', 80]]), TODAY)!; // prettier-ignore
    expect([...line.points.map((p) => p.y), line.asked]).toEqual([0.5, 0.5, 0.5]);
  });
});

test('of any goal: the months add up to what it has, and every point stands inside the drawing', () => {
  const { next: random } = seeded(2745);
  let [months, lines] = [0, 0];
  for (let i = 0; i < 1500; i++) {
    const def = randomYearGoal(random);
    const today = def.goal.abandoned_on ?? '2050-01-01'; // after everything written in any of them
    const over = addedOver(def, today, i % 2 ? 1 : 1000);
    if (over && def.goal.kind === 'sum') {
      months++;
      const late = def.entries.filter((e) => def.goal.abandoned_on !== null && e.day > def.goal.abandoned_on);
      const all = over.all.reduce((sum, a) => sum + (a.added ?? 0), 0);
      if (!late.length) expect(Math.round(all * 10 ** (def.goal.decimals ?? 0))).toBe(sumUnits(def));
    }
    const line = valueLine(def, today);
    if (!line) continue;
    lines++;
    for (const { x, y } of [...line.points, { x: 0, y: line.asked }])
      expect(x >= 0 && x <= 1 && y > 0 && y < 1, JSON.stringify([def.goal, line])).toBe(true);
  }
  expect([months > 50, lines > 50]).toEqual([true, true]);
});
