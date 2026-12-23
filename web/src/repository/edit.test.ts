// The planners on their own, with no repository: what a change row holds, what a version owns, and that an edit
// which changes nothing writes nothing. What both repositories do with them is in editing.test.ts.
import { expect, test } from 'vitest';
import { definitionsOf } from './definitions';
import { draftOf, planEdit, type PlanContext } from './edit';
import { historyOf, parseChange } from './history';
import { planUndo } from './undo';
import { TEST_PROFILE, testRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { makeRows } from '../model/rows';
import type { MetricChangeRow } from '../model/types';

const DEVICE = '00000000-0000-4000-8000-0000000000dd';

const defs = definitionsOf(testRows());
const sleep = defs.metrics.find((m) => m.metric.id === metricId('sleep'))!;

const context = (history: MetricChangeRow[] = [], now = '2026-12-20T10:00:00.000Z'): PlanContext => ({
  today: '2026-12-20',
  now,
  profileId: TEST_PROFILE,
  deviceId: DEVICE,
  metrics: defs.metrics.map((m) => m.metric),
  chains: [],
  history,
  hasValues: false,
});

test('an edit that changes nothing writes nothing, not even a history entry', () => {
  const plan = planEdit(sleep, draftOf(sleep), { from: '2026-12-10' }, context());
  expect(plan.writes).toEqual([]);
  expect(plan.change).toBeNull();
});

test('a change row holds the columns it changed, before and after, and the fields in words', () => {
  const draft = draftOf(sleep);
  const plan = planEdit(
    sleep,
    { ...draft, metric: { ...draft.metric, name: 'Rest' } },
    { from: '2026-12-10' },
    context(),
  );
  const change = parseChange(plan.change!);
  expect(change.kind).toBe('edit');
  expect(change.row).toMatchObject({ metric_id: sleep.metric.id, device_id: DEVICE, valid_from: '2026-12-10' });
  expect(change.before.rows).toEqual({ [`metrics/${sleep.metric.id}`]: { name: 'Sleep' } });
  expect(change.after.rows).toEqual({ [`metrics/${sleep.metric.id}`]: { name: 'Rest' } });
  expect(change.after.fields).toEqual([{ field: 'name', before: 'Sleep', after: 'Rest' }]);
  expect(plan.writes.map((w) => ('insert' in w ? ['insert', w.table] : ['set', w.table, w.set]))).toEqual([
    ['set', 'metrics', { name: 'Rest', updated_at: '2026-12-20T10:00:00.000Z' }],
    ['insert', 'metric_changes'],
  ]);
});

test('a version a change makes owns the fields the change set; one that follows it owns what it owned', () => {
  const draft = draftOf(sleep);
  const first = planEdit(
    sleep,
    { ...draft, answer: { ...draft.answer, required: 0 } },
    { from: '2026-12-10' },
    context(),
  );
  const made = first.next.versions.find((v) => v.valid_from === '2026-12-10')!;
  expect(parseChange(first.change!).after.own).toEqual({
    [`metric_versions/${made.id}`]: { required: first.change!.id },
  });
  // Its "when nothing is logged" from 1 December reaches 10 December, which keeps what it owns.
  const later = planEdit(
    first.next,
    { ...draftOf(first.next), answer: { ...draftOf(first.next).answer, when_blank: 'last' } },
    { from: '2026-12-01' },
    context([first.change!], '2026-12-20T10:00:01.000Z'),
  );
  const replaced = later.next.versions.find((v) => v.valid_from === '2026-12-10' && v.deleted_at === null)!;
  expect(replaced.id).not.toBe(made.id);
  expect(replaced).toMatchObject({ when_blank: 'last', required: 0 });
  expect(parseChange(later.change!).after.own[`metric_versions/${replaced.id}`]).toEqual({
    required: first.change!.id,
  });
});

test('an undo is a change of its own, and History says which change undid which', () => {
  const draft = draftOf(sleep);
  const edit = planEdit(
    sleep,
    { ...draft, metric: { ...draft.metric, name: 'Rest' } },
    { from: '2026-12-10' },
    context(),
  );
  const undo = planUndo(edit.next, edit.change!.id, context([edit.change!], '2026-12-20T10:00:01.000Z'));
  expect(undo.next.metric.name).toBe('Sleep');
  expect(parseChange(undo.change!)).toMatchObject({ kind: 'undo', after: { undoes: edit.change!.id } });
  expect(historyOf([edit.change!, undo.change!]).map((c) => [c.kind, c.undoneBy])).toEqual([
    ['undo', null],
    ['edit', undo.change!.id],
  ]);
});

test('a change row this version can’t read is kept, and reads as no change', () => {
  const row = makeRows(TEST_PROFILE, '2026-12-20T10:00:00.000Z').change(sleep.metric.id, DEVICE, 'rename', {
    before: 'not json',
    after: null,
  });
  expect(parseChange(row)).toMatchObject({
    kind: 'edit',
    before: { rows: {}, own: {} },
    after: { rows: {}, own: {}, undoes: null, fields: [] },
  });
});
