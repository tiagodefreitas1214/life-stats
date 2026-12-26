// The one check of a definition (the spec's "Checks before saving"): each refusal names its field and the row it is
// stored in, levels are counted by the ones in use, and the limit counts active and paused metrics only.
import { describe, expect, test } from 'vitest';
import type { MetricGoalRow, MetricRow, MetricVersionRow } from '../model/types';
import { makeRows } from '../model/rows';
import { TestMetric } from '../testing/metric';
import { limitIssue, MAX_METRICS, metricWarnings, validateMetric } from './validate';

const FROM = '2026-01-01';
const where = (m: TestMetric) => validateMetric(m.def).map((i) => `${i.table}.${i.field}`);

/** A metric that passes, with one version (an amount unless said) and optionally a goal. */
function metric(version: Partial<MetricVersionRow> = {}, goal?: Partial<MetricGoalRow>, row: Partial<MetricRow> = {}) {
  const m = new TestMetric(row);
  m.version(FROM, version);
  if (goal) m.goal(FROM, goal);
  return m;
}

/** A levels metric with these levels, in order. */
function levels(...names: (string | [string, { score?: number; retired_from?: string; deleted_at?: string }])[]) {
  const m = metric({ type: 'level' });
  for (const n of names) {
    if (typeof n === 'string') m.level(n);
    else m.level(n[0], n[1]);
  }
  return m;
}

const scale = { type: 'scale', min: 0, max: 10 } as const;

test('the metrics these tests start from pass', () => {
  for (const m of [
    metric(),
    metric(
      { type: 'bool', when_blank: 'default' },
      { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' },
    ),
    metric(scale, { target: 7, ideal: 8 }),
    metric({ input: 'increment', increment: 1, when_blank: 'default' }, { direction: 'at_most', target: 2 }),
    levels('None', 'Low'),
    // How it looks on the Log: a rating or an amount, one of its versions counted with +1 too.
    metric({ ...scale, log_control: 'number' }),
    metric({ min: 0, max: 6, log_control: 'bar' }),
    metric({ input: 'increment', increment: 1, when_blank: 'default', log_control: 'bar' }),
  ]) {
    expect(validateMetric(m.def)).toEqual([]);
  }
});

test.each<[string, () => TestMetric, string]>([
  ['an empty name', () => metric({}, undefined, { name: '' }), 'metrics.name'],
  ['a name of spaces', () => metric({}, undefined, { name: '   ' }), 'metrics.name'],
  ['a name of 61 characters', () => metric({}, undefined, { name: 'x'.repeat(61) }), 'metrics.name'],
  ['a sum or average of a yes/no', () => metric({ type: 'bool' }, undefined, { summary: 'total' }), 'metrics.summary'],
  ['a unit of 13 characters', () => metric({ unit: 'x'.repeat(13) }), 'metric_versions.unit'],
  ['4 decimals', () => metric({ decimals: 4 }), 'metric_versions.decimals'],
  ['half a decimal', () => metric({ decimals: 1.5 }), 'metric_versions.decimals'],
  ['a +1 step of 0', () => metric({ input: 'increment', increment: 0 }), 'metric_versions.increment'],
  ['a step of 0', () => metric({ step: 0 }), 'metric_versions.step'],
  ['limits upside down', () => metric({ min: 5, max: 5 }), 'metric_versions.min'],
  ['a rating with no highest', () => metric({ type: 'scale', min: 0 }), 'metric_versions.min'],
  ['a rating upside down', () => metric({ type: 'scale', min: 5, max: 1 }), 'metric_versions.min'],
  [
    'a yes/no said to look like a bar',
    () => metric({ type: 'bool', when_blank: 'default', log_control: 'bar' }),
    'metric_versions.log_control',
  ],
  ['a rating step that doesn’t fit its range', () => metric({ ...scale, step: 3 }), 'metric_versions.step'],
  ['a rating step of 0', () => metric({ ...scale, step: 0 }), 'metric_versions.step'],
  ['a yes/no keeping its last value', () => metric({ type: 'bool', when_blank: 'last' }), 'metric_versions.when_blank'],
  [
    'an optional +1 amount keeping its last value',
    () => metric({ input: 'increment', increment: 1, when_blank: 'last' }),
    'metric_versions.when_blank',
  ],
  [
    'an optional rating with a default',
    () => metric({ ...scale, when_blank: 'default' }),
    'metric_versions.when_blank',
  ],
  [
    'optional levels keeping the last',
    () => {
      const m = levels('None', 'Low');
      m.versions[0]!.when_blank = 'last';
      return m;
    },
    'metric_versions.when_blank',
  ],
  ['one level', () => levels('Only'), 'metrics.levels'],
  ['11 levels', () => levels(...Array.from({ length: 11 }, (_, i) => `L${i}`)), 'metrics.levels'],
  ['two levels called the same', () => levels('Low', ' low '), 'metric_levels.name'],
  ['a level with no name', () => levels('Low', ' '), 'metric_levels.name'],
  ['two levels with the same score', () => levels('Low', ['High', { score: 0 }]), 'metric_levels.score'],
  [
    'a kind of goal the answer doesn’t allow',
    () => metric({ type: 'bool' }, { measure: 'average', target: 1, period: 'week' }),
    'metric_goals.measure',
  ],
  ['a goal outside the rating’s range', () => metric(scale, { target: 11 }), 'metric_goals.target'],
  ['a goal outside the amount’s limits', () => metric({ min: 0, max: 5 }, { target: 6 }), 'metric_goals.target'],
  [
    '"between" upside down',
    () => metric({}, { direction: 'between', target: 9, target_high: 7 }),
    'metric_goals.target_high',
  ],
  [
    'more days than a week has',
    () => metric({}, { target: 7, days_count: 8, days_limit: 'at_least', period: 'week' }),
    'metric_goals.days_count',
  ],
  ['no weekday at all', () => metric({}, { target: 7, weekdays: 0 }), 'metric_goals.weekdays'],
  ['every day as "every N days"', () => metric({}, { target: 7, every_days: 1 }), 'metric_goals.every_days'],
  ['every 366 days', () => metric({}, { target: 7, every_days: 366 }), 'metric_goals.every_days'],
  ['an ideal short of the goal', () => metric({}, { target: 7, ideal: 6 }), 'metric_goals.ideal'],
  ['an ideal over a limit', () => metric({}, { direction: 'at_most', target: 4, ideal: 5 }), 'metric_goals.ideal'],
])('refused, naming the field and its row: %s', (_, make, field) => {
  const issues = validateMetric(make().def);
  expect(issues.map((i) => `${i.table}.${i.field}`)).toEqual([field]);
  expect(issues[0]!.reason).toMatch(/\w{3}/);
});

test('a summary is fine while any live version is an amount; a required yes/no never reads its blank rule', () => {
  const m = metric({}, undefined, { summary: 'average' });
  m.version('2026-06-01', scale);
  expect(where(m)).toEqual([]);
  expect(where(metric({ type: 'bool', required: 1, when_blank: 'blank' }))).toEqual([]);
});

test('only live versions are checked: a deleted one that would be refused is not', () => {
  const m = metric({ unit: 'x'.repeat(20) });
  m.version(FROM, { unit: 'h' });
  expect(m.versions[0]!.deleted_at).not.toBeNull();
  expect(where(m)).toEqual([]);
});

describe('levels are counted by the ones in use (not retired, not deleted); scores by every live one', () => {
  test('a retired level leaves 2 in use: fine; it leaves 1: refused', () => {
    expect(where(levels('None', 'Low', ['High', { retired_from: '2026-06-01' }]))).toEqual([]);
    expect(where(levels('None', ['Low', { retired_from: '2026-06-01' }]))).toEqual(['metrics.levels']);
  });

  test('11 levels with one retired, or one deleted: 10 in use, fine', () => {
    const names = Array.from({ length: 10 }, (_, i) => `L${i}`);
    expect(where(levels(...names, ['Old', { retired_from: '2026-06-01' }]))).toEqual([]);
    expect(where(levels(...names, ['Gone', { deleted_at: '2026-06-01T00:00:00.000Z' }]))).toEqual([]);
  });

  test('a retired level may share a name with one in use, but never its score', () => {
    expect(where(levels('None', 'Low', ['low', { retired_from: '2026-06-01' }]))).toEqual([]);
    expect(where(levels('None', 'Low', ['Old', { score: 1, retired_from: '2026-06-01' }]))).toEqual([
      'metric_levels.score',
    ]);
    // A deleted level's score is free again.
    expect(where(levels('None', 'Low', ['Gone', { score: 1, deleted_at: '2026-06-01T00:00:00.000Z' }]))).toEqual([]);
  });

  test('levels left behind by a change to another type are not counted', () => {
    const m = levels('Only');
    m.version('2026-06-01', scale);
    expect(where(m)).toEqual([]);
  });
});

test('an icon is checked only for its spelling: one this version doesn’t offer passes, an emoji doesn’t', () => {
  expect(where(metric({}, undefined, { icon: 'moon' }))).toEqual([]);
  expect(where(metric({}, undefined, { icon: 'an-icon-from-2030' }))).toEqual([]);
  expect(where(metric({}, undefined, { icon: null }))).toEqual([]);
  for (const icon of ['😀', 'Moon', 'moon ', '-moon', 'a'.repeat(41), '']) {
    expect(where(metric({}, undefined, { icon })), icon).toEqual(['metrics.icon']);
  }
});

test('a colour is a token name, checked only for its spelling: never a hex value', () => {
  expect(where(metric({}, undefined, { color: 'teal' }))).toEqual([]);
  expect(where(metric({}, undefined, { color: 'a-later-colour' }))).toEqual([]);
  for (const color of ['#336699', 'Teal', 'rgb(0,0,0)', '']) {
    expect(where(metric({}, undefined, { color })), color).toEqual(['metrics.color']);
  }
});

describe('a level named only with an emoji or symbols needs its description, which a screen reader reads', () => {
  test('"😀" alone is refused at its description; with one, or with a word beside it, it passes', () => {
    const bare = levels('😐', '😀');
    expect(validateMetric(bare.def).map((i) => [i.table, i.field, i.code, i.values])).toEqual([
      ['metric_levels', 'hint', 'issue.levelHint', { name: '😐' }],
      ['metric_levels', 'hint', 'issue.levelHint', { name: '😀' }],
    ]);
    const described = metric({ type: 'level' });
    described.level('😐', { hint: 'So-so' });
    described.level('😀', { hint: 'Happy' });
    expect(where(described)).toEqual([]);
    expect(where(levels('😐 meh', '😀 2', 'Ünïcode'))).toEqual([]);
  });

  test('a description of only spaces is none; a retired level isn’t asked', () => {
    const m = metric({ type: 'level' });
    m.level('None');
    m.level('Low');
    m.level('★', { hint: '   ' });
    m.level('☆', { retired_from: '2026-06-01' });
    expect(where(m)).toEqual(['metric_levels.hint']);
  });
});

describe('a second active metric with the same name is a warning, never a refusal', () => {
  const rows = makeRows('profile', '2026-01-01T00:00:00.000Z');

  test('the same name, whatever its case and spaces', () => {
    const m = metric({}, undefined, { name: 'Sleep' });
    const twin = rows.metric({ name: ' sleep ' });
    expect(metricWarnings(m.def, [m.metric, twin])).toEqual([
      {
        field: 'name',
        code: 'issue.sameName',
        values: { name: ' sleep ' },
        reason: 'another active metric is called " sleep "',
        table: 'metrics',
        id: m.metric.id,
      },
    ]);
    expect(validateMetric(m.def)).toEqual([]);
  });

  test('an archived or deleted one with that name is no warning', () => {
    const m = metric({}, undefined, { name: 'Sleep' });
    const others = [
      rows.metric({ name: 'Sleep', state: 'archived' }),
      rows.metric({ name: 'Sleep', deleted_at: '2026-01-02T00:00:00.000Z' }),
    ];
    expect(metricWarnings(m.def, [m.metric, ...others])).toEqual([]);
  });
});

describe(`at most ${MAX_METRICS} metrics: active ones count (paused too), archived and deleted ones don't`, () => {
  const rows = makeRows('profile', '2026-01-01T00:00:00.000Z');
  const many = (n: number, p: Partial<MetricRow> = {}, from = 0) =>
    Array.from({ length: n }, (_, i) => rows.metric({ name: `M${from + i}`, position: from + i, ...p }));

  test(`${MAX_METRICS} active metrics: fine; one more: the last one in order is refused`, () => {
    const at = many(200);
    expect(limitIssue(at)).toBeNull();
    const over = many(1, {}, 200);
    expect(limitIssue([...over, ...at])).toMatchObject({ field: 'state', table: 'metrics', id: over[0]!.id });
  });

  test('archived and deleted metrics are not counted', () => {
    const archived = many(5, { state: 'archived' }, 200);
    const deleted = many(5, { deleted_at: '2026-01-02T00:00:00.000Z' }, 205);
    expect(limitIssue([...many(200), ...archived, ...deleted])).toBeNull();
  });
});
