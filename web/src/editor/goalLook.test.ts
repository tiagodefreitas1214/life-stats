// "How it will look on your Log": the Log's own ring and line for a goal, on a made-up day. Every goal has one that
// goes well, it never reads the user's days, and its words are the Log's.
import { beforeEach, describe, expect, test } from 'vitest';
import { lineText } from '../log/line';
import type { MetricType } from '../model/types';
import { fakeToday } from '../testing/clock';
import { TEST_METRICS } from '../testing/definitions';
import { defOf, logged, seedStore } from '../testing/fixtures';
import { addDays } from '../util';
import { everyGoal } from '../testing/goals';
import { draftOfForm, newForm, withChange, type Form } from './form';
import { goalLook } from './goalLook';
import { previewOf } from './preview';

const TODAY = '2026-12-08';
beforeEach(() => {
  fakeToday(TODAY);
  seedStore();
});

/** The line of a goal chosen on the form, as the step shows it. */
function look(answer: MetricType, ...changes: Partial<Form>[]): string {
  const start = withChange(newForm('Guitar', TODAY), { answer, answerPicked: true, unit: 'min' });
  const { def } = previewOf(draftOfForm(changes.reduce<Form>(withChange, start)).draft!, TODAY);
  return lineText(goalLook(def!, TODAY)!);
}

describe('its words', () => {
  test.each<[string, MetricType, Partial<Form>[]]>([
    [
      '2 of 4 days, going well',
      'number',
      [
        { goal: 'reach', counting: 'days' },
        { daysCount: '4', target: '20' },
      ],
    ],
    ['50 of 100 min, going well', 'number', [{ goal: 'reach', counting: 'total' }, { target: '100' }]],
    ['20 min a day, going well', 'number', [{ goal: 'reach', counting: 'average' }, { target: '20' }]],
    ['15 of 20 min, going well · 3 of 3 days', 'number', [{ goal: 'reach' }, { target: '20' }]],
    ['30 min left, goal met · 4 of 4 days', 'number', [{ goal: 'under' }, { target: '60' }]],
    ['1 day left, going well · this week', 'bool', [{ goal: 'under' }, { daysCount: '2' }]],
    ['2 of 4 days, going well', 'bool', [{ goal: 'reach' }, { daysCount: '4' }]],
    ['Day 7 of 14, going well · next on 15 Dec', 'bool', [{ goal: 'reach' }, { which: 'every_n', everyDays: '14' }]],
    ['average 7, going well · at least 7', 'scale', [{ goal: 'reach', counting: 'average' }, { target: '7' }]],
    ['5 days without, going well · next mark 7', 'bool', [{ goal: 'none' }]],
  ])('%s', (line, answer, changes) => {
    expect(look(answer, ...changes)).toBe(line);
  });
});

test('every goal the model accepts has its ring and its line', () => {
  const cases = everyGoal(TODAY);
  const lines = cases.map(({ def }) => goalLook(def, TODAY));
  let well = 0;
  lines.forEach((line, i) => {
    expect(line && 'ring' in line.place, cases[i]!.name).toBe(true);
    expect(lineText(line!), cases[i]!.name).not.toBe('');
    if (['going', 'met', 'ideal'].includes(line!.state!)) well++;
  });
  // Only a goal nobody could be meeting looks otherwise: 100,000 min a week at 90 a day, or a total below nothing.
  expect(well / cases.length).toBeGreaterThan(0.97);
});

test('nothing of the user’s is in it: the same with no days and with a log', () => {
  const goals = () => TEST_METRICS.flatMap((m) => goalLook(defOf(m.key), TODAY) ?? []).map(lineText);
  const empty = goals();
  expect(empty.length).toBeGreaterThan(2);
  const days = Array.from({ length: 40 }, (_, i) => addDays(TODAY, -i));
  seedStore({ log: days.map((day) => logged(day, { gym: 1, sleep: 3 })) });
  expect(goals()).toEqual(empty);
});

test('without a goal there is nothing to show', () => {
  const { def } = previewOf(
    draftOfForm(withChange(newForm('Guitar', TODAY), { answer: 'bool', answerPicked: true })).draft!,
    TODAY,
  );
  expect(goalLook(def!, TODAY)).toBeNull();
});
