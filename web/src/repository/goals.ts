// The goal rows an edit leaves (ADR 0015, 0016). A goal is judged on the version in force on each day, so a rating's
// goal needs a row of its own wherever the range changes: 3 of 5 is written again as 6 of 10 from the day the range
// becomes 0 to 10. An edit says what each stretch of days should mean (an intent); this module writes the rows that
// say it on the versions as they now are, touching as few rows as it can. No I/O here.
import { convert } from '../metrics/scale';
import type { RowMaker } from '../model/rows';
import type { Day, MetricGoalRow, MetricVersionRow } from '../model/types';
import { same, type RowSet } from './rowset';
import { tidy } from './save';
import type { GoalFields } from './types';
import { versionAt } from './versions';

export const GOAL_COLUMNS = [
  'measure',
  'direction',
  'target',
  'target_high',
  'ideal',
  'period',
  'days_count',
  'days_limit',
  'weekdays',
  'every_days',
  'strict',
] as const satisfies readonly (keyof GoalFields)[];

/** What a goal's numbers are measured on: a rating's are on its range. */
export type Measure = Pick<MetricVersionRow, 'type' | 'min' | 'max'>;

/** A row that ends a goal from its day: no target. */
export const ENDING: GoalFields = {
  measure: 'day',
  direction: 'at_least',
  target: null,
  target_high: null,
  ideal: null,
  period: 'day',
  days_count: null,
  days_limit: null,
  weekdays: null,
  every_days: null,
  strict: 0,
};

export const goalFieldsOf = (g: GoalFields): GoalFields =>
  Object.fromEntries(GOAL_COLUMNS.map((c) => [c, g[c]])) as unknown as GoalFields;

export const sameGoal = (a: GoalFields, b: GoalFields) => GOAL_COLUMNS.every((c) => same(a[c], b[c]));

/** True when a row is a goal; false when it ends one. */
export const isGoalFields = (g: GoalFields) => g.direction === 'none' || g.target !== null;

/**
 * A goal's numbers read on another measurement: a rating's by percentage (3 of 5 is 6 of 10), an ideal number of
 * days as it is. Anything else stays as it is.
 */
export function onMeasure(g: GoalFields, from: Measure | undefined, to: Measure | undefined): GoalFields {
  if (!from || !to || from.type !== 'scale' || to.type !== 'scale' || !isGoalFields(g) || g.direction === 'none') {
    return g;
  }
  const c = (n: number | null) => (n === null ? null : tidy(convert(n, from, to) ?? n));
  return {
    ...g,
    target: c(g.target),
    target_high: c(g.target_high),
    ideal: g.days_count === null ? c(g.ideal) : g.ideal,
  };
}

/** One stretch of days and the goal it should have, from `from` until the next intent. */
export interface Intent {
  from: Day;
  fields: GoalFields;
  /** The row it comes from, kept (moved or converted in place) when it can be. */
  source: MetricGoalRow | null;
  /** What its numbers are measured on, on a day. */
  meant: (day: Day) => Measure | undefined;
}

const live = (goals: readonly MetricGoalRow[]) =>
  goals.filter((g) => g.deleted_at === null).sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1));

/**
 * The intents of the live goal rows: each row's numbers mean what they meant on the versions of the days it was in
 * force (`versions` and `spans`: the versions and the goal rows before the change), and on the version of its first
 * day beyond them.
 */
export function intentsOf(
  goals: readonly MetricGoalRow[],
  versions: readonly MetricVersionRow[],
  spans: readonly MetricGoalRow[] = goals,
): Intent[] {
  const was = live(spans);
  return live(goals).map((g) => {
    const at = was.findIndex((w) => w.id === g.id);
    const end = at < 0 ? g.valid_from : (was[at + 1]?.valid_from ?? null);
    return {
      from: g.valid_from,
      fields: goalFieldsOf(g),
      source: g,
      meant: (day: Day) => versionAt(versions, day >= g.valid_from && (end === null || day < end) ? day : g.valid_from),
    };
  });
}

/** The intent in force on `day`. */
export const intentOn = (intents: readonly Intent[], day: Day) =>
  [...intents]
    .sort((a, b) => (a.from < b.from ? -1 : 1))
    .filter((i) => i.from <= day)
    .at(-1);

/**
 * Write the goal rows so each intent reads as it means on the versions now in force. A stretch is split wherever the
 * goal's numbers read differently (a rating's range changes); `days` are every day such a change may start on. A row
 * is moved or converted in place when it can be, a row no intent needs any more is soft-deleted, and only what is
 * missing is inserted.
 */
export function writeGoals(set: RowSet, intents: Intent[], days: readonly Day[], rows: RowMaker) {
  const versions = set.versions;
  const sorted = [...intents].sort((a, b) => (a.from < b.from ? -1 : 1));
  const wanted: { from: Day; fields: GoalFields; source: MetricGoalRow | null }[] = [];
  sorted.forEach((intent, i) => {
    const to = sorted[i + 1]?.from ?? null;
    const starts = [intent.from, ...days.filter((d) => d > intent.from && (to === null || d < to))];
    let last: GoalFields | null = null;
    for (const day of [...new Set(starts)].sort()) {
      const fields = onMeasure(intent.fields, intent.meant(day), versionAt(versions, day));
      if (last && sameGoal(last, fields)) continue;
      wanted.push({ from: day, fields, source: day === intent.from ? intent.source : null });
      last = fields;
    }
  });

  const live = set.goals.filter((g) => g.deleted_at === null);
  const used = new Set<MetricGoalRow>();
  const paired = wanted.map((w) => {
    const row = w.source && w.source.deleted_at === null && !used.has(w.source) ? w.source : undefined;
    if (row) used.add(row);
    return { w, row };
  });
  for (const p of paired) {
    if (p.row) continue;
    p.row = live.find((g) => !used.has(g) && g.valid_from === p.w.from);
    if (p.row) used.add(p.row);
  }
  for (const g of live) if (!used.has(g)) set.remove('metric_goals', g);
  for (const { w, row } of paired) {
    if (!row) {
      set.insert('metric_goals', rows.goal(set.metric.id, w.from, { ...w.fields }));
      continue;
    }
    const changes: Partial<MetricGoalRow> = {};
    if (row.valid_from !== w.from) changes.valid_from = w.from;
    for (const c of GOAL_COLUMNS) if (!same(row[c], w.fields[c])) Object.assign(changes, { [c]: w.fields[c] });
    if (Object.keys(changes).length) set.set('metric_goals', row, changes);
  }
}
