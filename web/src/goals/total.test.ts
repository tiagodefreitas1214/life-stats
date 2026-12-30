// What a lower total takes back: what was written last, whatever its day, and never what was taken away.
import { describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import { randomYearGoal, yearGoal } from '../testing/yearGoals';
import type { YearGoalDef } from './defs';
import { fromUnits, sumUnits, toUnits } from './done';
import { lastAdded, takenBack } from './total';

/** What goes, as amounts, and what the last one is left at. */
const said = (def: YearGoalDef, total: number) => {
  const { gone, smaller } = takenBack(def, total);
  return [gone.map((e) => e.amount), smaller && [smaller.entry.amount, smaller.amount]];
};

/** The goal once those are taken back. */
function after(def: YearGoalDef, total: number): YearGoalDef {
  const { gone, smaller } = takenBack(def, total);
  const entries = def.entries
    .filter((e) => !gone.includes(e))
    .map((e) => (e === smaller?.entry ? { ...e, amount: smaller.amount } : e));
  return { ...def, entries };
}

describe('a lower total', () => {
  const saved = yearGoal('sum', { target: 5000 }, [
    ['2027-03-01', 500],
    ['2027-05-01', 300],
    ['2027-02-01', 150],
  ]);

  test('takes back what was written last, whatever its day, and leaves the last one smaller', () => {
    expect(said(saved, 800)).toEqual([[150], null]);
    expect(said(saved, 700)).toEqual([[150], [300, 200]]);
    expect(said(saved, 900)).toEqual([[], [150, 100]]);
    expect(said(saved, 0)).toEqual([[150, 300, 500], null]);
  });

  test('a total that is the same or higher takes nothing back', () => {
    expect(said(saved, 950)).toEqual([[], null]);
    expect(said(saved, 2000)).toEqual([[], null]);
  });

  test('what was taken away stays: taking it back would make the sum go up', () => {
    const spent = yearGoal('sum', { target: 5000 }, [
      ['2027-03-01', 500],
      ['2027-04-01', 100],
      ['2027-05-01', -200],
    ]);
    expect(said(spent, 350)).toEqual([[], [100, 50]]);
    expect(said(spent, 0)).toEqual([[100], [500, 200]]);
  });

  test('of two written at once, always the same one', () => {
    const at = saved.entries[0]!.created_at;
    const both = { ...saved, entries: saved.entries.map((e) => ({ ...e, created_at: at })) };
    const last = [...both.entries].sort((a, b) => (a.id < b.id ? 1 : -1))[0]!;
    expect(takenBack({ ...both, entries: [...both.entries].reverse() }, 949).smaller?.entry.id).toBe(last.id);
    expect(takenBack(both, 949).smaller?.entry.id).toBe(last.id);
  });

  test('decimals are taken as whole numbers, with no rounding', () => {
    const paid = yearGoal('sum', { target: 1, decimals: 2 }, [['2027-02-01', 0.1], ['2027-02-02', 0.2]]); // prettier-ignore
    expect(said(paid, 0.15)).toEqual([[], [0.2, 0.05]]);
    expect(said(paid, 0.3)).toEqual([[], null]);
  });
});

test('whatever is in a sum, it comes down to the total asked for, exactly', () => {
  const random = seeded(2712);
  let tried = 0;
  for (let n = 0; n < 2000; n++) {
    const def = randomYearGoal(random.next);
    if (def.goal.kind !== 'sum' || sumUnits(def) <= 0) continue;
    const total = fromUnits(def, Math.floor(random.next() * sumUnits(def)));
    const next = after(def, total);
    expect(sumUnits(next)).toBe(toUnits(def, total));
    expect(next.entries.every((e) => e.amount !== 0)).toBe(true);
    tried++;
  }
  expect(tried).toBeGreaterThan(100);
});

test('what was added last is what was written last, and never what was taken away', () => {
  expect(lastAdded(yearGoal('sum', { target: 5 }))).toBeNull();
  const def = yearGoal('sum', { target: 5 }, [['2027-05-01', 2], ['2027-02-01', 1], ['2027-06-01', -1]]); // prettier-ignore
  expect(lastAdded(def)?.day).toBe('2027-02-01');
});
