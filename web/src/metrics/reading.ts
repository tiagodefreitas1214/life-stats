// What a metric says on a day (ADR 0015): the value logged, read with its own version; or, with nothing logged, the
// default, the last value, blank, unanswered, skipped, paused, before its first day, or a day still to come. Every
// reading says which, whether it counts, and whether the day was paused. A default is never stored: it is worked out
// here, so the app always knows what was really logged. A value logged on a paused day stays logged and counts in
// averages, totals and charts; goals, streaks, slips and "every N days" read `paused` and treat the day as paused
// (step 5.11a).
import type {
  Day,
  Instant,
  MetricIncrementRow,
  MetricLevelRow,
  MetricValueRow,
  MetricVersionRow,
} from '../model/types';
import { addDays } from './calendar';
import {
  firstDay,
  levelById,
  noneLevelOn,
  otherMeasure,
  pausedOn,
  sameMeasurement,
  versionById,
  versionOn,
  type MetricDef,
} from './defs';

export type ReadingKind =
  /** A value or +1 taps were logged. */
  | 'logged'
  /** Optional, nothing logged: the default (no, 0, the "none" level, or the metric's own empty value). */
  | 'default'
  /** Optional, nothing logged, keeps the last value: shown with its day, never counted. */
  | 'last'
  /** Optional, nothing logged, stays blank. */
  | 'blank'
  /** Required, nothing logged: listed in the days to fill in until it is answered or skipped. */
  | 'unanswered'
  /** Left blank on purpose. */
  | 'skipped'
  /** Paused, nothing logged: never asked for, and it counts nowhere. */
  | 'paused'
  /** Before the metric's first day, nothing logged: no default fills it. */
  | 'before'
  /** After today. */
  | 'later';

/**
 * Out of an amount's limits or a rating's range; a level no longer offered; another type, unit or range; or stored in
 * a way that can't be read (a version or level the metric doesn't have, a number that isn't one): never counted.
 */
export type ReadingMark = 'out_of_range' | 'retired_level' | 'other_version' | 'unreadable';

export interface Reading {
  day: Day;
  kind: ReadingKind;
  /** An amount or rating, a yes/no's 1 or 0, a level's score; for 'last', the value shown; otherwise null. */
  value: number | null;
  level: MetricLevelRow | null;
  /** What the value is read with: a logged value's own version, otherwise the one in force on the day. */
  version: MetricVersionRow | null;
  /** True when the day counts in stats, goals and streaks: a value logged, or the default of a day that is over. */
  counts: boolean;
  /** For 'last': the day the value shown was logged. */
  from: Day | null;
  marks: readonly ReadingMark[];
  /**
   * True when a live pause covers the day, whatever was logged: a goal, a streak, a slip's streak and "every N days"
   * neither add nor break on it, while a value logged still counts in averages and totals.
   */
  paused: boolean;
}

/** A day's typed value as stored: live rows only count (a deleted one is skipped). */
export type LoggedValue = Pick<MetricValueRow, 'value' | 'level_id' | 'version_id'> & { deleted_at?: Instant | null };
/**
 * One +1 tap or hand correction as stored, or a day's taps of one version summed. `plusOnes` says how many of them are
 * +1s made since the day's newest hand correction: what Undo +1 can take back (left out when none).
 */
export type LoggedTap = Pick<MetricIncrementRow, 'amount' | 'version_id'> & {
  deleted_at?: Instant | null;
  plusOnes?: number;
};

/** What was stored for one metric on one day. */
export interface DayLog {
  value?: LoggedValue | null;
  taps?: readonly LoggedTap[];
  /** A skip of this metric or of the whole day. */
  skipped?: boolean;
}

export type MetricLog = ReadonlyMap<Day, DayLog>;

const NONE: readonly ReadingMark[] = [];
const UNREADABLE: readonly ReadingMark[] = ['unreadable'];

/** The reading of every day from `from` to `to`, both included, in order. */
export function readDays(def: MetricDef, from: Day, to: Day, log: MetricLog, today: Day): Reading[] {
  const out: Reading[] = [];
  let last = lastLoggedBefore(def, from, log, today);
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const reading = readDay(def, day, log.get(day), today, last);
    if (reading.kind === 'logged') last = reading;
    out.push(reading);
  }
  return out;
}

/**
 * One day's reading. `last` is the latest logged reading before it, for a metric that keeps its last value; the
 * value shown is only shown, and only on a day measured the same way.
 */
export function readDay(
  def: MetricDef,
  day: Day,
  entry: DayLog | undefined,
  today: Day,
  last?: Reading | null,
): Reading {
  const inForce = versionOn(def, day);
  const paused = pausedOn(def, day);
  const logged = entry && readLogged(def, day, entry, inForce, today);
  if (logged) return paused ? { ...logged, paused } : logged;
  const empty = (kind: ReadingKind): Reading => ({
    day,
    kind,
    value: null,
    level: null,
    version: inForce,
    counts: false,
    from: null,
    marks: NONE,
    paused,
  });
  const first = firstDay(def);
  if (day > today) return empty('later');
  if (!inForce || first === null || day < first) return empty('before');
  if (paused) return empty('paused');
  if (entry?.skipped) return empty('skipped');
  if (inForce.required) return empty('unanswered');
  if (inForce.when_blank === 'last') {
    if (!last || last.value === null || !last.version || !sameMeasurement(last.version, inForce)) return empty('blank');
    return { ...empty('last'), value: last.value, level: last.level, version: last.version, from: last.day };
  }
  if (inForce.when_blank === 'blank') return empty('blank');
  const fallback = defaultOn(def, inForce, day);
  if (!fallback) return empty('blank');
  // Reading 1: a default counts once its day is over; today's is a hint until then.
  return { ...empty('default'), value: fallback.value, level: fallback.level, counts: day < today };
}

/** The default of an optional metric on `day`, or null when the rule gives none (a rating with no empty value). */
export function defaultOn(
  def: MetricDef,
  version: MetricVersionRow,
  day: Day,
): { value: number; level: MetricLevelRow | null } | null {
  switch (version.type) {
    case 'bool':
      return { value: 0, level: null };
    case 'level': {
      const none = noneLevelOn(def, day);
      return none ? { value: none.score, level: none } : null;
    }
    case 'number':
      return { value: version.empty_value ?? 0, level: null };
    case 'scale':
      return version.empty_value === null ? null : { value: version.empty_value, level: null };
  }
}

/**
 * A day's logged reading, or null when nothing live was logged. Its total is the typed value plus the taps that
 * measure the same way, whichever version is in force (ADR 0015): from typed to +1 the taps add to the day's value;
 * values of another type or unit are never added. A live row that can't be read makes the whole day unreadable
 * rather than a total that leaves part of it out: it is logged, never counted, and a new answer replaces it.
 */
function readLogged(
  def: MetricDef,
  day: Day,
  entry: DayLog,
  inForce: MetricVersionRow | null,
  today: Day,
): Reading | null {
  const typed = entry.value && !entry.value.deleted_at ? entry.value : null;
  const liveTaps = (entry.taps ?? []).filter((t) => !t.deleted_at);
  if (!typed && liveTaps.length === 0) return null;
  const unreadable = (readWith: MetricVersionRow | null): Reading => ({
    day,
    kind: 'logged',
    value: null,
    level: null,
    version: readWith,
    counts: false,
    from: null,
    marks: UNREADABLE,
    paused: false,
  });
  const taps: { amount: number; version: MetricVersionRow }[] = [];
  for (const t of liveTaps) {
    const version = versionById(def, t.version_id);
    if (!version || !Number.isFinite(t.amount)) return unreadable(inForce);
    taps.push({ amount: t.amount, version });
  }
  let version: MetricVersionRow;
  let value: number;
  let level: MetricLevelRow | null = null;
  if (typed) {
    const typedVersion = versionById(def, typed.version_id);
    if (!typedVersion) return unreadable(inForce);
    version = typedVersion;
    if (typedVersion.type === 'level') {
      level = typed.level_id === null ? null : levelById(def, typed.level_id);
      if (!level) return unreadable(typedVersion);
      value = level.score;
    } else {
      if (typeof typed.value !== 'number' || !Number.isFinite(typed.value)) return unreadable(typedVersion);
      value = typed.value + sum(taps, typedVersion);
    }
  } else {
    const own =
      taps.find((t) => t.version.id === inForce?.id) ??
      taps.find((t) => inForce && sameMeasurement(t.version, inForce));
    version = (own ?? taps.at(-1)!).version;
    value = sum(taps, version);
  }
  const marks: ReadingMark[] = [];
  if ((version.type === 'number' || version.type === 'scale') && outside(value, version)) marks.push('out_of_range');
  if (level && (level.deleted_at !== null || (level.retired_from !== null && level.retired_from <= today))) {
    marks.push('retired_level');
  }
  if (inForce && otherMeasure(version, inForce)) marks.push('other_version');
  return { day, kind: 'logged', value, level, version, counts: true, from: null, marks, paused: false };
}

const sum = (taps: readonly { amount: number; version: MetricVersionRow }[], like: MetricVersionRow) =>
  taps.reduce((total, t) => (sameMeasurement(t.version, like) ? total + t.amount : total), 0);

const outside = (value: number, v: MetricVersionRow) =>
  (v.min !== null && value < v.min) || (v.max !== null && value > v.max);

/** The latest logged reading before `day`, for a metric that keeps its last value. */
function lastLoggedBefore(def: MetricDef, day: Day, log: MetricLog, today: Day): Reading | null {
  if (!def.versions.some((v) => v.when_blank === 'last')) return null;
  const earlier = [...log.keys()].filter((d) => d < day).sort();
  for (let i = earlier.length - 1; i >= 0; i--) {
    const d = earlier[i]!;
    const r = readLogged(def, d, log.get(d)!, versionOn(def, d), today);
    if (r) return r;
  }
  return null;
}
