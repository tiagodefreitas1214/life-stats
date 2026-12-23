// One metric's definition for the tests of metrics/, built row by row with the model's defaults (model/rows.ts), and
// what was logged for it, day by day. No database: the readings and goals are pure.
import type { DayLog, LoggedTap, LoggedValue, MetricLog } from '../metrics/reading';
import type { MetricDef } from '../metrics/defs';
import { makeRows } from '../model/rows';
import type * as T from '../model/types';
import type { LoggedDay } from '../repository/types';
import { NOW } from './model';

const rows = makeRows('00000000-0000-4000-8000-000000000001', NOW);
const DELETED = '2026-12-20T08:00:00.000Z';

export class TestMetric {
  readonly metric: T.MetricRow;
  readonly versions: T.MetricVersionRow[] = [];
  readonly goals: T.MetricGoalRow[] = [];
  readonly levels: T.MetricLevelRow[] = [];
  readonly pauses: T.MetricPauseRow[] = [];
  readonly chains: T.MetricChainRow[] = [];

  constructor(metric: Partial<T.MetricRow> = {}) {
    this.metric = rows.metric({ name: 'Test', ...metric });
  }

  /** A version from `from`; the newest live one on that day is replaced (soft-deleted), as a same-day change does. */
  version(from: T.Day, p: Partial<T.MetricVersionRow> = {}): T.MetricVersionRow {
    for (const v of this.versions) if (v.valid_from === from && !v.deleted_at) v.deleted_at = DELETED;
    const v = rows.version(this.metric.id, from, p);
    this.versions.push(v);
    return v;
  }

  goal(from: T.Day, p: Partial<T.MetricGoalRow> = {}): T.MetricGoalRow {
    for (const g of this.goals) if (g.valid_from === from && !g.deleted_at) g.deleted_at = DELETED;
    const g = rows.goal(this.metric.id, from, p);
    this.goals.push(g);
    return g;
  }

  /** Levels in order, scored 0, 1, 2… unless a score is given. */
  level(name: string, p: Partial<T.MetricLevelRow> = {}): T.MetricLevelRow {
    const l = rows.level(this.metric.id, this.levels.length, name, p);
    this.levels.push(l);
    return l;
  }

  pause(from: T.Day, to: T.Day | null): T.MetricPauseRow {
    const p = rows.pause(this.metric.id, from, { to_day: to });
    this.pauses.push(p);
    return p;
  }

  get def(): MetricDef {
    return {
      metric: this.metric,
      versions: this.versions,
      goals: this.goals,
      levels: this.levels,
      pauses: this.pauses,
      chains: this.chains,
    };
  }
}

/** A typed value, a yes/no's 1 or 0, under `version`. */
export const typed = (version: T.MetricVersionRow, value: number): LoggedValue => ({
  value,
  level_id: null,
  version_id: version.id,
});

/** A logged level, stored by its id alone. */
export const picked = (version: T.MetricVersionRow, level: T.MetricLevelRow): LoggedValue => ({
  value: null,
  level_id: level.id,
  version_id: version.id,
});

/** +1 taps (or hand corrections) under `version`. */
export const taps = (version: T.MetricVersionRow, ...amounts: number[]): LoggedTap[] =>
  amounts.map((amount) => ({ amount, version_id: version.id }));

/** What was logged, by day: a value alone, or a day's whole entry. */
export function logOf(days: Record<T.Day, LoggedValue | DayLog>): MetricLog {
  return new Map(
    Object.entries(days).map(([day, entry]) => [day, 'version_id' in entry ? { value: entry as LoggedValue } : entry]),
  );
}

/** A day as the repository gives it, for the store: each metric's typed value, or its taps. */
export function loggedOn(day: T.Day, ...entries: [TestMetric, LoggedValue | readonly LoggedTap[]][]): LoggedDay {
  const out: LoggedDay = { day, values: {}, taps: {} };
  for (const [m, entry] of entries) {
    if (Array.isArray(entry)) out.taps[m.metric.id] = [...(entry as readonly LoggedTap[])];
    else out.values[m.metric.id] = entry as LoggedValue;
  }
  return out;
}

/** Days `from`, `from + 1`… with the same value each. */
export function everyDay(from: T.Day, count: number, entry: (day: T.Day, i: number) => LoggedValue | DayLog | null) {
  const out: Record<T.Day, LoggedValue | DayLog> = {};
  for (let i = 0; i < count; i++) {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const day = d.toISOString().slice(0, 10);
    const e = entry(day, i);
    if (e) out[day] = e;
  }
  return out;
}
