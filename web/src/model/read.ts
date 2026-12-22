// What the model derives instead of storing (ADR 0013), as reads the Repository uses: the version, goal or cost in
// force on a day (the live row with the latest valid_from on or before it), a +1 metric's total for a day (the sum of
// its live increments), and whether a metric was paused on a day.
import type { SqlDriver } from '../db/driver';
import type { Day, MetricCostRow, MetricGoalRow, MetricVersionRow } from './types';

type Dated = 'metric_versions' | 'metric_goals' | 'metric_costs';

async function inForce<T>(db: SqlDriver, table: Dated, metricId: string, day: Day): Promise<T | null> {
  const rows = await db.query(
    `SELECT * FROM ${table} WHERE metric_id = ? AND valid_from <= ? AND deleted_at IS NULL
     ORDER BY valid_from DESC LIMIT 1`,
    [metricId, day],
  );
  return (rows[0] as T | undefined) ?? null;
}

/** Of a metric's dated rows already read, the live one in force on `day`: the same rule as the queries here. */
export function inForceOn<T extends { valid_from: Day; deleted_at: string | null }>(
  rows: readonly T[],
  day: Day,
): T | null {
  let best: T | null = null;
  for (const r of rows) {
    if (r.deleted_at !== null || r.valid_from > day) continue;
    if (!best || r.valid_from > best.valid_from) best = r;
  }
  return best;
}

/** How the metric was measured on `day`: what a value logged that day is stored under. */
export const versionOn = (db: SqlDriver, metricId: string, day: Day) =>
  inForce<MetricVersionRow>(db, 'metric_versions', metricId, day);

/** True when a goal row is a goal: 'none at all', or any other direction with a target. Otherwise it ends one. */
export const isGoal = (goal: MetricGoalRow) => goal.direction === 'none' || goal.target !== null;

/** The metric's goal on `day`; null when it had none (or a row with no target ended it). */
export async function goalOn(db: SqlDriver, metricId: string, day: Day): Promise<MetricGoalRow | null> {
  const goal = await inForce<MetricGoalRow>(db, 'metric_goals', metricId, day);
  return goal && isGoal(goal) ? goal : null;
}

/** What the habit being quit cost on `day`. */
export const costOn = (db: SqlDriver, metricId: string, day: Day) =>
  inForce<MetricCostRow>(db, 'metric_costs', metricId, day);

/** A +1 metric's total on `day`: the sum of its live increments, corrections included; null when none. */
export async function dayTotal(db: SqlDriver, metricId: string, day: Day): Promise<number | null> {
  const [row] = await db.query<{ total: number | null }>(
    'SELECT SUM(amount) AS total FROM metric_increments WHERE metric_id = ? AND day = ? AND deleted_at IS NULL',
    [metricId, day],
  );
  return row?.total ?? null;
}

/** True when a live pause covers `day` (an open pause covers every day from its start). */
export async function pausedOn(db: SqlDriver, metricId: string, day: Day): Promise<boolean> {
  const rows = await db.query(
    `SELECT 1 FROM metric_pauses WHERE metric_id = ? AND deleted_at IS NULL AND from_day <= ?
     AND (to_day IS NULL OR to_day >= ?) LIMIT 1`,
    [metricId, day, day],
  );
  return rows.length > 0;
}
