// Saving a day's answers, as rows to write: the one plan both repositories carry out (LocalRepository as SQL, the fake
// on its rows in memory), so they can't drift apart. No I/O here.
//
// - Only the metrics answered change; a value no one touched keeps its own version (ADR 0015).
// - A new or changed value is checked against, and stored under, the version in force on its day; before the
//   metric's first day, under its first version.
// - Clearing deletes what the day holds for the metric (a soft delete, so it syncs): a live value always holds a
//   number or a level.
// - A +1 metric's answer is the day's total: one 'manual' row for the difference, so taps from other devices are
//   never overwritten. A typed value replaces the day's taps: they are deleted in the same transaction, so going
//   back to +1 later doesn't add them again.
import { sameMeasurement, versionOn, type MetricDef } from '../metrics/defs';
import { readDay } from '../metrics/reading';
import type { RowMaker } from '../model/rows';
import type { Day, Instant, MetricIncrementRow, MetricValueRow, MetricVersionRow } from '../model/types';
import type { Answer } from './types';

/** What a day already holds for one metric: its value row (live or deleted: its id is derived) and its live taps. */
export interface Held {
  value: MetricValueRow | null;
  taps: readonly MetricIncrementRow[];
}

export type RowChange =
  | { table: 'metric_values'; insert: MetricValueRow }
  | { table: 'metric_increments'; insert: MetricIncrementRow }
  | { table: 'metric_values' | 'metric_increments'; id: string; set: Partial<MetricValueRow & MetricIncrementRow> };

/** A sum of taps and a correction, rounded so 0.1 + 0.2 makes 0.3, not 0.30000000000000004. */
export const tidy = (n: number) => Math.round(n * 1e9) / 1e9;

/** The rows that save `answer` for `def` on `day`, after checking it: empty when nothing changes. */
export function planAnswer(
  def: MetricDef,
  day: Day,
  held: Held,
  answer: Answer,
  rows: RowMaker,
  now: Instant,
): RowChange[] {
  const version = versionOn(def, day);
  if (!version) throw new Error(`${def.metric.name} has no version, so its values cannot be saved.`);
  const deleted = { updated_at: now, deleted_at: now };
  const liveValue = held.value && held.value.deleted_at === null ? held.value : null;
  const dropTaps = (): RowChange[] =>
    held.taps.filter((t) => t.deleted_at === null).map((t) => ({ table: 'metric_increments', id: t.id, set: deleted }));
  if (answer === null) {
    const out = dropTaps();
    if (liveValue) out.push({ table: 'metric_values', id: liveValue.id, set: deleted });
    return out;
  }
  const { number, levelId } = checkAnswer(def, version, day, answer);
  if (version.input === 'increment') {
    // The day's total as it reads now: its typed value plus the taps that measure the same way.
    const current = readDay(def, day, { value: liveValue, taps: held.taps }, day);
    if (current.marks.includes('unreadable')) {
      // Nothing can be added to a total that can't be read: the answer replaces what is stored.
      const out = dropTaps();
      if (liveValue) out.push({ table: 'metric_values', id: liveValue.id, set: deleted });
      const row = rows.increment(def.metric.id, day, version.id, number!, { source: 'manual' });
      return [...out, { table: 'metric_increments', insert: row }];
    }
    const total =
      current.kind === 'logged' && current.version && sameMeasurement(current.version, version) ? current.value! : 0;
    const amount = tidy(number! - total);
    if (amount === 0 && current.kind === 'logged') return [];
    return [
      {
        table: 'metric_increments',
        insert: rows.increment(def.metric.id, day, version.id, amount, { source: 'manual' }),
      },
    ];
  }
  const out = dropTaps();
  const row = rows.value(def.metric.id, day, version.id, number, { level_id: levelId });
  if (!held.value) out.push({ table: 'metric_values', insert: row });
  else if (
    held.value.deleted_at !== null ||
    held.value.value !== number ||
    held.value.level_id !== levelId ||
    held.value.version_id !== version.id
  ) {
    out.push({
      table: 'metric_values',
      id: held.value.id,
      set: {
        value: number,
        level_id: levelId,
        version_id: version.id,
        source: 'manual',
        updated_at: now,
        deleted_at: null,
      },
    });
  }
  return out;
}

/**
 * An answer checked against the version it will be stored under, as its columns: a yes/no's 1 or 0, a number inside
 * the limits, or a level of the metric in use that day (stored by its id alone: its score is read through it).
 */
export function checkAnswer(
  def: MetricDef,
  v: MetricVersionRow,
  day: Day,
  answer: NonNullable<Answer>,
): { number: number | null; levelId: string | null } {
  const name = def.metric.name;
  if (v.type === 'level') {
    const id = 'level' in answer ? answer.level : null;
    const level = def.levels.find((l) => l.id === id && l.deleted_at === null);
    if (!level) throw new Error(`${name} must be one of its levels`);
    if (
      (level.from_day !== null && level.from_day > day) ||
      (level.retired_from !== null && level.retired_from <= day)
    ) {
      throw new Error(`${name} had no level "${level.name}" on ${day}`);
    }
    return { number: null, levelId: level.id };
  }
  const value = 'value' in answer ? answer.value : null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(v.type === 'bool' ? `${name} must be yes or no` : `${name} must be a number`);
  }
  if (v.type === 'bool') {
    if (value !== 0 && value !== 1) throw new Error(`${name} must be yes or no`);
    return { number: value, levelId: null };
  }
  const lo = v.min ?? 0;
  const hi = v.max ?? 1e9;
  if (value < lo || value > hi) throw new Error(`${name} must be between ${lo} and ${hi}`);
  if (v.decimals === 0 && !Number.isInteger(value)) throw new Error(`${name} must be a whole number`);
  if (v.type === 'scale' && v.step) {
    const k = (value - lo) / v.step;
    if (Math.abs(k - Math.round(k)) > 1e-9) throw new Error(`${name} must go in steps of ${v.step}`);
  }
  return { number: value, levelId: null };
}
