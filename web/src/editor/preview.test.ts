// What the creator shows before saving: the examples under each kind of goal in the metric's own unit, and the
// preview's line of Stats, labelled as an example when nothing is logged.
import { beforeEach, expect, test } from 'vitest';
import { fakeToday } from '../testing/clock';
import { seedStore } from '../testing/fixtures';
import { draftOfForm, newForm, withChange, type AnswerKind, type Form } from './form';
import { exampleText, previewOf, sampleOf, statsLine } from './preview';

const TODAY = '2026-12-08';

beforeEach(() => {
  fakeToday(TODAY);
  seedStore();
});

const defOf = (answer: AnswerKind, patch: Partial<Form> = {}) => {
  const f = withChange(withChange(newForm('Meditation', TODAY), { answer, answerPicked: true }), patch);
  return previewOf(draftOfForm(f).draft!, TODAY).def!;
};

test('each kind of goal has an example in the metric’s own unit', () => {
  const minutes = defOf('number', { unit: 'min' });
  expect(exampleText('reach', minutes, TODAY)).toBe('20 min or more a day');
  expect(exampleText('under', minutes, TODAY)).toBe('at most 20 min a day');
  expect(exampleText('between', minutes, TODAY)).toBe('16 min to 20 min a day');
  expect(exampleText('total', minutes, TODAY)).toBe('100 min or more a week');
  expect(exampleText('average', minutes, TODAY)).toBe('at most 20 min a day on average, each week');
  expect(exampleText('days', minutes, TODAY)).toBe('on 3 days a week (20 min or more)');
  expect(exampleText('none', minutes, TODAY)).toBe('none at all');
  expect(exampleText('days', defOf('bool'), TODAY)).toBe('on 3 days a week');
  expect(exampleText('under', defOf('level'), TODAY)).toBe('Low or lower a day');
  expect(exampleText('reach', defOf('scale'), TODAY)).toBe('7 or more a day');
  expect(exampleText('average', defOf('scale'), TODAY)).toBe('7 or more on average, each week');
});

test('made-up numbers stay inside the answer: 70% up a rating, the middle of the limits, three +1 steps', () => {
  expect(sampleOf(defOf('scale').versions[0]!)).toBe(7);
  expect(sampleOf(defOf('scale', { low: '1', high: '5', step: '0.5' }).versions[0]!)).toBe(4);
  expect(sampleOf(defOf('number', { min: '0', max: '3', decimals: 1 }).versions[0]!)).toBe(1.5);
  expect(sampleOf(defOf('number', { plusOne: true, increment: '2' }).versions[0]!)).toBe(6);
});

test('with nothing logged, the Stats line is an example, said to be one', () => {
  expect(statsLine(defOf('number', { unit: 'min' }), new Map(), TODAY)).toBe('Example: average 20 min a day');
  expect(statsLine(defOf('number', { unit: 'km', plusOne: true }), new Map(), TODAY)).toBe(
    'Example: about 21 km a week',
  );
  expect(statsLine(defOf('bool'), new Map(), TODAY)).toBe('Example: done on 18 of 30 days');
  expect(statsLine(defOf('scale'), new Map(), TODAY)).toBe('Example: average 7 of 10');
  expect(statsLine(defOf('level'), new Map(), TODAY)).toBe('Example: 12 of 30 days above None');
});

test('with values logged, the Stats line reads them', () => {
  const def = defOf('number', { unit: 'h', decimals: 1, firstDay: '2026-12-01' });
  const v = def.versions[0]!.id;
  const log = new Map([
    ['2026-12-06', { value: { value: 7, level_id: null, version_id: v } }],
    ['2026-12-07', { value: { value: 8, level_id: null, version_id: v } }],
  ]);
  expect(statsLine(def, log, TODAY)).toBe('Last 30 days: average 7.5 h a day');
});
