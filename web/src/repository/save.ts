// Saving a day's answers, as rows to write: the one plan both repositories carry out (LocalRepository as SQL, the fake
// on its rows in memory), so they can't drift apart. No I/O here.
//
// - Only the metrics answered change; a value no one touched keeps its own version (ADR 0015).
// - A new or changed value is checked against, and stored under, the version in force on its day; before the
//   metric's first day, under its first version.
// - Clearing deletes what the day holds for the metric (a soft delete, so it syncs): a live value always holds a
//   number or a level.
// - A +1 metric's answer is the day's total. When it is what is left after taking back the newest taps, those taps are
//   deleted, so the others keep their times; otherwise one 'manual' row holds the difference, so taps from other
//   devices are never overwritten. A typed value replaces the day's taps: they are deleted in the same transaction, so going
//   back to +1 later doesn't add them again.
// - The first thing logged for the user's today adds the day to `logged_days`, what the logging streak counts, and
//   taking everything back that same day removes it (ADR 0021): in the save's own transaction, and never for a past day.
// - A tap is one 'plus_one' row of the metric's step.
// - "Clear" deletes what the day holds for a metric at one instant, which says which rows its Undo brings back.
import { sameMeasurement, versionOn, type MetricDef } from '../metrics/defs';
import { readDay } from '../metrics/reading';
import { MAX_AMOUNT } from '../model/limits';
import type { RowMaker } from '../model/rows';
import type { Day, Instant, LoggedDayRow, MetricIncrementRow, MetricValueRow, MetricVersionRow } from '../model/types';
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

/** The change of the day's row in `logged_days`. */
export type SameDayChange =
  { table: 'logged_days'; insert: LoggedDayRow } | { table: 'logged_days'; id: string; set: Partial<LoggedDayRow> };

/** What a plan of `logged_days` needs to know of the day: whose today it is, its row, and the ids of all it holds. */
export interface SameDay {
  day: Day;
  /** The user's today (rules.ts, `userToday`). */
  today: Day;
  /** The day's own row, live or deleted: its id is derived. */
  row: LoggedDayRow | null;
  /** The ids of every live value and +1 of the day, any metric's, before `changes`. */
  live: readonly string[];
}

/**
 * The day's row in `logged_days` after `changes` are written with it: the day counts once something was logged for it
 * on that very day, however little ("no" too), and stops only when all of it is taken back while it is still today.
 * Any other day is left as it is: filling in the past counts for no day, and deleting it breaks nothing.
 */
export function planSameDay(
  { day, today, row, live }: SameDay,
  changes: readonly RowChange[],
  rows: RowMaker,
  now: Instant,
): SameDayChange[] {
  if (day !== today || !changes.length) return [];
  const holds = new Set(live);
  let logs = false;
  for (const c of changes) {
    const id = 'insert' in c ? c.insert.id : c.id;
    if ('insert' in c || c.set.deleted_at === null) {
      holds.add(id);
      logs = true;
    } else if (c.set.deleted_at) holds.delete(id);
  }
  const counted = row !== null && row.deleted_at === null;
  if (!holds.size && counted) return [{ table: 'logged_days', id: row.id, set: { updated_at: now, deleted_at: now } }];
  if (!logs || !holds.size || counted) return [];
  return row
    ? [{ table: 'logged_days', id: row.id, set: { updated_at: now, deleted_at: null } }]
    : [{ table: 'logged_days', insert: rows.loggedDay(day) }];
}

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
  if (answer === null) return planClear(held, now);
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
    const back = amount < 0 ? newestTaps(def, version, held.taps, -amount) : null;
    if (back) return back.map((t): RowChange => ({ table: 'metric_increments', id: t.id, set: deleted }));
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
 * The row of one +1 on `day`: a 'plus_one' row of the metric's step, under the version in force that day. Taps are
 * added, never summed into one row, so taps made at different moments (and, later, on different devices) can't
 * overwrite each other. Refused when the metric isn't counted with +1 that day, or when the day's total would go
 * over its highest value.
 */
export function planTap(def: MetricDef, day: Day, held: Held, rows: RowMaker): RowChange[] {
  const name = def.metric.name;
  const version = versionOn(def, day);
  if (!version) throw new Error(`${name} has no version, so its values cannot be saved.`);
  if (version.input !== 'increment') throw new Error(`${name} isn't counted with +1 on ${day}`);
  const step = version.increment ?? 1;
  const liveValue = held.value && held.value.deleted_at === null ? held.value : null;
  const current = readDay(def, day, { value: liveValue, taps: held.taps }, day);
  const total =
    current.kind === 'logged' && current.version && sameMeasurement(current.version, version) ? current.value! : 0;
  if (version.max !== null && tidy(total + step) > version.max) {
    throw new Error(`${name} can't go over ${version.max}`);
  }
  return [{ table: 'metric_increments', insert: rows.increment(def.metric.id, day, version.id, step) }];
}

/**
 * The day's newest taps that add up to `amount` exactly, by what each really added (the step may have changed that day),
 * or null when none do. Only the ones made since the newest hand correction: it says what the total was, so the taps
 * before it are part of that total. A tap measured another way isn't in the total either.
 */
function newestTaps(
  def: MetricDef,
  version: MetricVersionRow,
  taps: readonly MetricIncrementRow[],
  amount: number,
): MetricIncrementRow[] | null {
  const live = taps.filter((t) => t.deleted_at === null);
  const since = live.reduce((at, t) => (t.source === 'manual' && t.created_at > at ? t.created_at : at), '');
  const sameMeasure = (t: MetricIncrementRow) => {
    const own = def.versions.find((v) => v.id === t.version_id);
    return !!own && sameMeasurement(own, version);
  };
  const newestFirst = live
    .filter((t) => t.source === 'plus_one' && t.created_at > since && sameMeasure(t))
    .sort((a, b) => (a.created_at > b.created_at ? -1 : a.created_at < b.created_at ? 1 : a.id > b.id ? -1 : 1));
  const back: MetricIncrementRow[] = [];
  let sum = 0;
  for (const tap of newestFirst) {
    back.push(tap);
    sum = tidy(sum + tap.amount);
    if (sum >= amount) break;
  }
  return sum === amount ? back : null;
}

/** Taking back all that the day holds for a metric, as a soft delete of every row at one instant. */
export function planClear(held: Held, now: Instant): RowChange[] {
  const set = { updated_at: now, deleted_at: now };
  const out = held.taps
    .filter((t) => t.deleted_at === null)
    .map((t): RowChange => ({ table: 'metric_increments', id: t.id, set }));
  if (held.value?.deleted_at === null) out.push({ table: 'metric_values', id: held.value.id, set });
  return out;
}

/**
 * The Undo of a "Clear": exactly the rows it deleted, back as they were, so a tap keeps its time and a value its own
 * version. `held` has the deleted taps too, and `at` is when it cleared. Refused once the metric has another answer that
 * day: bringing the old one back would add to it, or take its place.
 */
export function planUndoClear(held: Held, at: Instant, now: Instant): RowChange[] {
  if (held.value?.deleted_at === null || held.taps.some((t) => t.deleted_at === null)) {
    throw new Error("there is another answer that day, so the one cleared can't come back");
  }
  const set = { updated_at: now, deleted_at: null };
  const out = held.taps
    .filter((t) => t.deleted_at === at)
    .map((t): RowChange => ({ table: 'metric_increments', id: t.id, set }));
  if (held.value?.deleted_at === at) out.push({ table: 'metric_values', id: held.value.id, set });
  if (!out.length) throw new Error('what was cleared is no longer kept');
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
  const hi = v.max ?? MAX_AMOUNT;
  if (value < lo || value > hi) throw new Error(`${name} must be between ${lo} and ${hi}`);
  if (v.decimals === 0 && !Number.isInteger(value)) throw new Error(`${name} must be a whole number`);
  if (v.type === 'scale' && v.step) {
    const k = (value - lo) / v.step;
    if (Math.abs(k - Math.round(k)) > 1e-9) throw new Error(`${name} must go in steps of ${v.step}`);
  }
  return { number: value, levelId: null };
}
