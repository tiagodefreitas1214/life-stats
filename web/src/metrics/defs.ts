// A metric's definition as the readings use it: its row with every version, goal, level, pause and chain it ever had,
// deleted ones included, since a value may still point to a version replaced on the same day (ADR 0015). Everything
// "in force" on a day reads live rows only, through the same rule as model/read.ts.
import { inForceOn, isGoal } from '../model/read';
import type {
  Day,
  MetricChainRow,
  MetricGoalRow,
  MetricLevelRow,
  MetricPauseRow,
  MetricRow,
  MetricVersionRow,
} from '../model/types';
import { addDays } from './calendar';

export interface MetricDef {
  metric: MetricRow;
  /** Every version, deleted ones included. */
  versions: readonly MetricVersionRow[];
  /** Every goal row, deleted ones included. */
  goals: readonly MetricGoalRow[];
  /** Every level, retired and deleted ones included. */
  levels: readonly MetricLevelRow[];
  pauses: readonly MetricPauseRow[];
  /** Its cue (step 5.12): the row naming the metric it comes after, deleted or not; at most one (a derived id). */
  chains: readonly MetricChainRow[];
}

const byStart = <T extends { valid_from: Day }>(a: T, b: T) =>
  a.valid_from < b.valid_from ? -1 : a.valid_from > b.valid_from ? 1 : 0;

/** The live versions, oldest first. */
export const liveVersions = (def: MetricDef): MetricVersionRow[] =>
  def.versions.filter((v) => v.deleted_at === null).sort(byStart);

/** The metric's first day: its first live version's valid_from (ADR 0015: tracked_from is gone). */
/** "Important" (step 5.10): its priority is 'high'. */
export const isImportant = (def: MetricDef): boolean => def.metric.priority === 'high';

/** `items` with the important ones first, each part in the order it had (the user's order). */
export function importantFirst<T>(items: readonly T[], important: (item: T) => boolean): T[] {
  return [...items.filter(important), ...items.filter((x) => !important(x))];
}

export const firstDay = (def: MetricDef): Day | null => liveVersions(def)[0]?.valid_from ?? null;

/**
 * How the metric is measured on `day`: the live version in force then. Before the first day it is the first version,
 * the one a value logged that early is stored under; null only for a metric with no live version.
 */
export function versionOn(def: MetricDef, day: Day): MetricVersionRow | null {
  return inForceOn(def.versions, day) ?? liveVersions(def)[0] ?? null;
}

/** A version by its id, deleted or not: what a value logged under it is read with. */
export const versionById = (def: MetricDef, id: string): MetricVersionRow | null =>
  def.versions.find((v) => v.id === id) ?? null;

/** The goal on `day`, or null when there was none: no row yet, or a row with no target that ended it. */
export function goalOn(def: MetricDef, day: Day): MetricGoalRow | null {
  const goal = inForceOn(def.goals, day);
  return goal && isGoal(goal) ? goal : null;
}

/** The metric it comes after ("After Coffee: Journal"), or null: its live chain row's cue. */
export const cueOf = (def: MetricDef): string | null =>
  def.chains.find((c) => c.deleted_at === null)?.after_metric_id ?? null;

/** True when a live pause covers `day`; an open pause covers every day from its start. */
export const pausedOn = (def: MetricDef, day: Day): boolean =>
  def.pauses.some((p) => p.deleted_at === null && p.from_day <= day && (p.to_day === null || p.to_day >= day));

/** A level by its id, deleted or retired or not: a logged level keeps its level. */
export const levelById = (def: MetricDef, id: string): MetricLevelRow | null =>
  def.levels.find((l) => l.id === id) ?? null;

/** The levels in use on `day`: live, added on or before it, and not retired by then. */
export const levelsOn = (def: MetricDef, day: Day): MetricLevelRow[] =>
  def.levels.filter(
    (l) =>
      l.deleted_at === null &&
      (l.from_day === null || l.from_day <= day) &&
      (l.retired_from === null || l.retired_from > day),
  );

/**
 * The "none" level on `day`: the lowest score among the levels in use then (ADR 0015), not the first on screen and
 * not the lowest today. It is an optional levels metric's default, and a slip is a level above it, so retiring a
 * level or adding a lower one later never changes what past days say.
 */
export function noneLevelOn(def: MetricDef, day: Day): MetricLevelRow | null {
  let lowest: MetricLevelRow | null = null;
  for (const l of levelsOn(def, day)) if (!lowest || l.score < lowest.score) lowest = l;
  return lowest;
}

const unitKey = (unit: string | null) => (unit ?? '').trim();

/**
 * True when two versions measure the same way: the same type and the same unit (ADR 0015). Typed or +1, required,
 * what shows when nothing is logged and a rating's range don't change the measurement: averages go on across them,
 * a rating's by percentage. Only a new type or a unit of another size splits them.
 */
export const sameMeasurement = (a: MetricVersionRow, b: MetricVersionRow): boolean =>
  a.type === b.type && unitKey(a.unit) === unitKey(b.unit);

/** True when a value logged under `own` is read with a mark on a day `inForce` measures: another type, unit or range. */
export const otherMeasure = (own: MetricVersionRow, inForce: MetricVersionRow): boolean =>
  !sameMeasurement(own, inForce) || (own.type === 'scale' && (own.min !== inForce.min || own.max !== inForce.max));

/**
 * The versions an edit of presentation reaches (the unit's spelling, the words, decimals, the steps, an amount's
 * limits, the time format): `version` and the earlier ones that measure the same way, oldest first. With v1 in L and
 * v2 in ml, an edit of v2 leaves v1 as it is. Versions replaced on their own day are reached too: values logged
 * before the replacement still point to them, and they must read with the same words as their day's live version.
 */
export const presentationReach = (def: MetricDef, version: MetricVersionRow): MetricVersionRow[] =>
  [...def.versions].sort(byStart).filter((v) => v.valid_from <= version.valid_from && sameMeasurement(v, version));

/** A run of live versions in a row that measure the same way: averages and charts go on inside one, never across. */
export interface Segment {
  from: Day;
  /** The last day, or null for the run still in force. */
  to: Day | null;
  versions: MetricVersionRow[];
}

/** The metric's comparable runs of versions, oldest first. */
export function segments(def: MetricDef): Segment[] {
  const out: Segment[] = [];
  for (const v of liveVersions(def)) {
    const last = out.at(-1);
    if (last && sameMeasurement(last.versions[0]!, v)) last.versions.push(v);
    else {
      if (last) last.to = addDays(v.valid_from, -1);
      out.push({ from: v.valid_from, to: null, versions: [v] });
    }
  }
  return out;
}

/** The run a version belongs to; a deleted version, the run of the live version that measures the same way and
 *  starts on its day, or else of the one in force then. */
export function segmentOf(def: MetricDef, version: MetricVersionRow): Segment | null {
  const all = segments(def);
  const hit = all.find((s) => s.versions.some((v) => v.id === version.id));
  if (hit) return hit;
  const at = all.find((s) => s.from <= version.valid_from && (s.to === null || s.to >= version.valid_from));
  return at && sameMeasurement(at.versions[0]!, version) ? at : null;
}
