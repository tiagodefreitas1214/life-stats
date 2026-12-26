// The place and the second line of a metric's row on the Log (docs/specs/design.md, "What it says"): how its goal is
// going, as the ring draws it and in words ("1 of 5 h, behind"), or, without a goal, its last days and what they come
// to ("4.3 on average"). It counts the open day's unsaved answer, and says nothing about a day not answered yet.
//
// Everything reads the store's kept readings and judgements, or, with a draft, those readings with the draft's day read
// again, so no row reads five years on its own. The creator's preview draws the same row from a log of its own
// (logSource), for a metric the store doesn't hold yet.
import { judgedOf, judgementsOf, metricLog, readingsOf, today, type Judgements } from '../data';
import { language, t, type Language } from '../i18n';
import { daysFrom } from '../metrics/calendar';
import { firstDay, levelsOn, versionOn, type MetricDef } from '../metrics/defs';
import { goalValue } from '../metrics/goals';
import { LAST_DAYS, lastDaysOf, type LastDays } from '../metrics/lastDays';
import { readDays, type DayLog, type Reading } from '../metrics/reading';
import { isLimit, isPast, ringOf, type Ring, type RingState } from '../metrics/ring';
import { judgeSlips } from '../metrics/slips';
import type { Day, MetricVersionRow } from '../model/types';
import type { Answer } from '../repository/types';
import type { Piece } from '../editor/entries';
import { named } from '../shell/notice';
import { goalWords, shownOf } from '../stats';
import { addDays, fmt, numShort, plural, shortDate } from '../util';

/** Where a row reads a metric's days: the store's (the Log), or a log of its own (a preview). */
export interface DaySource {
  now: Day;
  /** What was logged for the metric, by day. */
  log(def: MetricDef): ReadonlyMap<Day, DayLog>;
  /** Every reading from where its data starts to today, one per day. */
  all(def: MetricDef): readonly Reading[];
  /** Its goal judged over `all`. */
  judged(def: MetricDef): Judgements;
}

/** The store's days: the kept readings and judgements. */
export const storeSource = (): DaySource => ({
  now: today(),
  log: (def) => metricLog(def.metric.id),
  all: readingsOf,
  judged: judgedOf,
});

/** The days of one metric's own log (empty for a metric not saved yet), read once. */
export function logSource(log: ReadonlyMap<Day, DayLog>, now: Day): DaySource {
  let all: Reading[] | null = null;
  let judged: Judgements | null = null;
  const source: DaySource = {
    now,
    log: () => log,
    all(def) {
      if (!all) {
        let from = firstDay(def) ?? now;
        for (const day of log.keys()) if (day < from) from = day;
        all = readDays(def, from < now ? from : now, now, log, now);
      }
      return all;
    },
    judged: (def) => (judged ??= judgementsOf(def, source.all(def), now)),
  };
  return source;
}

export interface RowLine {
  /** What goes in the 44 px place: the goal's ring, or the last days of a metric without one. */
  place: { ring: Ring } | { days: LastDays };
  /** The state's sign and word, when the goal is judged. */
  state: RingState | null;
  /** The state is a limit that was passed: its sign is its own. */
  past: boolean;
  word: string | null;
  /** The numbers, in words; the user's own names marked. Empty with nothing to say. */
  text: readonly Piece[];
  /** The change from the 7 days before, for an average without a goal: its sign and its size. */
  change: { up: boolean; text: string } | null;
  /** What is said besides, each only where there is room for it whole: "5 of 6 days", "this month". */
  besides: readonly string[];
}

/** What the day's log reads as with the draft's answer in it. */
function withAnswer(def: MetricDef, day: Day, held: DayLog | undefined, answer: Answer): DayLog {
  const version = versionOn(def, day);
  if (answer === null || !version) return { skipped: held?.skipped };
  const value = 'level' in answer ? { value: null, level_id: answer.level } : { value: answer.value, level_id: null };
  return { skipped: held?.skipped, value: { ...value, version_id: version.id } };
}

/** Every reading from where the data starts to today, with the draft's day read again with its answer. */
function allWith(src: DaySource, def: MetricDef, day: Day, draft: Answer): readonly Reading[] {
  const now = src.now;
  const kept = src.all(def);
  const log = new Map(src.log(def));
  log.set(day, withAnswer(def, day, log.get(day), draft));
  const first = kept[0]?.day;
  const i = first === undefined ? -1 : daysFrom(first, day);
  if (first === undefined || kept[i]?.day !== day) {
    // A day before the start (or after today): read from it, as a save there would move the start.
    return readDays(def, first === undefined || day < first ? day : first, now, log, now);
  }
  const copy = kept.slice();
  copy[i] = readDays(def, day, day, log, now)[0]!;
  return copy;
}

/** The row's place and line for `day`, with the draft's answer for it (undefined when not touched). */
export function rowLine(def: MetricDef, day: Day, draft: Answer | undefined, src: DaySource = storeSource()): RowLine {
  const readings = draft === undefined ? src.all(def) : allWith(src, def, day, draft);
  const slips = () =>
    (draft === undefined ? src.judged(def).slips : judgeSlips(def, readings, src.now))?.slips ?? undefined;
  const ring = ringOf(def, day, src.now, { readings, slips: slips() });
  if (!ring) return { place: { days: lastDaysOf(def, day, readings) }, ...withoutGoal(def, day, readings) };
  const { text, besides } = goalNumbers(def, ring, day, src.now);
  return {
    place: { ring },
    state: ring.state,
    past: isPast(ring),
    word: ring.state && t('row.state.' + (ring.idealSoFar ? 'idealSoFar' : isPast(ring) ? 'past' : ring.state)),
    text: [{ text }],
    change: null,
    besides: ring.wholeFrom ? [wholeFrom(ring)] : ring.why === 'undecided' ? [t('row.undecided')] : besides,
  };
}

/** Each metric's lines on the days they were asked for, kept with its readings (KEPT_LINES). */
interface KeptLines {
  def: MetricDef;
  lng: Language;
  byDay: Map<Day, RowLine>;
}
/**
 * The store reads again only the metric that changed, and every metric on a new day: a line goes with the readings it
 * came from, so a tap on Coffee works out Coffee's line and no other.
 */
const KEPT_LINES = new WeakMap<readonly Reading[], KeptLines>();

/** The row's line for `day` as the store has it, the same object until its metric or the language changes. */
export function keptLine(def: MetricDef, day: Day): RowLine {
  const readings = readingsOf(def);
  const lng = language();
  let kept = KEPT_LINES.get(readings);
  if (kept?.def !== def || kept.lng !== lng) KEPT_LINES.set(readings, (kept = { def, lng, byDay: new Map() }));
  let line = kept.byDay.get(day);
  if (!line) kept.byDay.set(day, (line = rowLine(def, day, undefined)));
  return line;
}

/** The whole line as one sentence, for a tooltip: what a narrow row has no room to show. */
export const lineText = (line: RowLine): string =>
  [
    line.text.map((p) => p.text).join('') + (line.word ? (line.text.length ? ', ' : '') + line.word : ''),
    line.change ? (line.change.up ? '+' : '−') + line.change.text : '',
    ...line.besides,
  ]
    .filter(Boolean)
    .join(' · ');

// ------------------------------------------------------------ with a goal

type Said = { text: string; besides: string[] };
/** The numbers, as short as they can be, so a phone shows them whole beside the state's word; and what there is besides. */
const said = (text: string, ...besides: (string | null)[]): Said => ({
  text,
  besides: besides.filter((s): s is string => !!s),
});

/** "First full week from 28 Dec": when a goal's first whole period starts, or the next one after a pause. */
const wholeFrom = (ring: Ring): string =>
  t((ring.why === 'first' ? 'row.firstWhole.' : 'row.nextWhole.') + ring.goal.period, {
    date: shortDate(ring.wholeFrom!),
  });

/** What the ring's numbers say, by the kind of goal. */
function goalNumbers(def: MetricDef, ring: Ring, day: Day, now: Day): Said {
  const v = ring.version;
  const n = (x: number) => numShort(v, x);
  if (ring.shape === 'next') return everyDays(ring);
  switch (ring.kind) {
    case 'none':
      if (ring.why === 'slip') return said(t('row.startsAgain'));
      return said(
        t('row.daysWithout', { count: ring.value ?? 0 }),
        ring.state === 'met' ? null : t('row.nextMark', { count: ring.target }),
      );
    case 'total':
    case 'days': {
      const amount = (x: number) => (ring.kind === 'days' ? plural(x, 'day') : n(x));
      return said(overPeriod(ring, now, amount), idealNext(ring, amount), thisPeriod(ring, now));
    }
    case 'average':
      return averageNumbers(ring, now);
    default:
      return dailyNumbers(def, ring, day, now);
  }
}

/** A total or a number of days: how much of it is there, or, for a limit, how much is left. */
function overPeriod(ring: Ring, now: Day, amount: (x: number) => string): string {
  const { goal, value, target } = ring;
  // "2 of 3 days", "1 of 5 h": the unit is said once, but a time has its own in each.
  const bare = (x: number) => (ring.kind === 'days' ? fmt(x) : numShort({ ...ring.version, unit: null }, x));
  if (goal.direction === 'between' && ring.kind === 'total')
    return t('row.between', { value: bare(value ?? 0), low: bare(target), high: amount(goal.target_high!) });
  if (!isLimit(goal)) return t('row.of', { value: bare(value ?? 0), target: amount(target) });
  if (ring.over !== null) return t('row.over', { v: amount(ring.over) });
  if (ring.end < now) return t('row.atMostOf', { value: bare(value ?? 0), target: amount(target) });
  return leftOf(ring.left ?? 0, amount);
}

/** "3 cups left", "None left". */
const leftOf = (left: number, amount: (x: number) => string): string =>
  left > 0 ? t('row.left', { v: amount(left), count: left }) : t('row.noneLeft');

/** "this month": which period a goal still running is about. A week is what every row means without a word, but for
 *  what is left of a limit. */
function thisPeriod(ring: Ring, now: Day): string | null {
  const { goal } = ring;
  if (ring.end < now || (goal.period === 'week' && !isLimit(goal))) return null;
  return t('row.this.' + goal.period);
}

/** Once the goal is met, what its ideal asks for. */
const idealNext = (ring: Ring, amount: (x: number) => string): string | null =>
  ring.state === 'met' && ring.goal.ideal !== null ? t('goal.ideal', { v: amount(ring.goal.ideal) }) : null;

/** An average: an amount a day against its goal, or a rating as it stands. */
function averageNumbers(ring: Ring, now: Day): Said {
  const { goal, value, target, version: v } = ring;
  const n = (x: number) => numShort(v, x);
  const asks =
    goal.direction === 'between'
      ? t('row.range', { low: n(target), high: n(goal.target_high!) })
      : t(goal.direction === 'at_most' ? 'row.atMost' : 'row.atLeast', { v: n(target) });
  const during = thisPeriod(ring, now);
  if (v.type !== 'number')
    return value === null ? said(asks, during) : said(t('stat.average', { v: n(value) }), asks, during);
  if (value === null) return said(t('row.aDay', { v: asks }), during);
  if (goal.direction !== 'at_least') return said(t('row.aDay', { v: n(value) }), asks, during);
  const text =
    value >= target ? n(value) : t('row.of', { value: numShort({ ...v, unit: null }, value), target: n(target) });
  return said(t('row.aDay', { v: text }), idealNext(ring, n), during);
}

/** A goal for each day: the open day's own amount against it, and the days of the week that met it. */
function dailyNumbers(def: MetricDef, ring: Ring, day: Day, now: Day): Said {
  const { goal, value, version: v } = ring;
  const n = (x: number) => numShort(v, x);
  const days = ring.judged ? t('stat.ofDays', { done: ring.met, count: ring.judged }) : null;
  if (ring.why === 'before') return said(t('row.before'));
  if (ring.why === 'notAsked') {
    const not = t(day === now ? 'row.notToday' : 'row.notThatDay');
    return said(days ? not + ' · ' + days : not);
  }
  const shown = shownOf(def, day);
  const asks = shown ? goalWords(shown, { ...goal, ideal: null }, v, day) : '';
  if (goal.direction === 'between') {
    // The day's own value is at the end of the row: the line says where it falls.
    if (value !== null && value < goal.target!) return said(t('row.below', { v: n(goal.target!) }), days);
    if (value !== null && value > goal.target_high!) return said(t('row.above', { v: n(goal.target_high!) }), days);
    const low = numShort({ ...v, unit: v.time_format ? v.unit : null }, goal.target!);
    return said(t('row.range', { low, high: n(goal.target_high!) }), days);
  }
  // A rating, a level or a yes says itself, at the end of the row: the line says what is asked of it.
  if (v.type !== 'number') return days ? said(days, v.type === 'bool' ? null : asks) : said(asks);
  if (goal.direction === 'at_most') {
    if (ring.over !== null) return said(t('row.over', { v: n(ring.over) }), days);
    if (day === now) return said(leftOf(ring.left ?? 0, n), days);
    return value === null
      ? said(asks, days)
      : said(t('row.atMostOf', { value: numShort({ ...v, unit: null }, value), target: n(goal.target!) }), days);
  }
  if (value === null) return said(asks, days);
  return said(t('row.of', { value: numShort({ ...v, unit: null }, value), target: n(goal.target!) }), days);
}

/** "Every 14 days": the day it is on, or how late it is. */
function everyDays(ring: Ring): Said {
  if (ring.value === null) return said(t('row.notDone'));
  const next = ring.due && ring.late === 0 ? t('row.nextOn', { date: shortDate(ring.due) }) : null;
  if (ring.value === 0) return said(t('row.doneThatDay'), next);
  if (ring.late > 0) return said(t('row.late', { count: ring.late }));
  return said(t('row.dayOf', { day: ring.value, of: ring.target }), next);
}

// ------------------------------------------------------------ without one

/** The last 7 days, or those since it began: an average and how it changed, a total, the yeses, or its best level. */
function withoutGoal(def: MetricDef, day: Day, readings: readonly Reading[]): Omit<RowLine, 'place'> {
  const none: Omit<RowLine, 'place'> = {
    state: null,
    past: false,
    word: null,
    text: [],
    change: null,
    besides: [],
  };
  const v = versionOn(def, day);
  const first = firstDay(def);
  if (!v || first === null || day < first) return none;
  const from = addDays(day, 1 - LAST_DAYS);
  const values = valuesIn(readings, from, day, v);
  if (!values.length) return none;
  const of = Math.min(LAST_DAYS, daysFrom(first, day) + 1);
  if (v.type === 'bool') {
    const count = values.filter((x) => x.n === 1).length;
    return { ...none, text: [{ text: t('row.yesDays', { count, of }) }] };
  }
  if (v.type === 'level') return { ...none, text: levelDays(def, day, values, of) };
  const sum = (all: readonly { n: number }[]) => all.reduce((s, x) => s + x.n, 0);
  if (v.type === 'number' && def.metric.summary === 'total')
    return { ...none, text: [{ text: t('row.inDays', { v: numShort(v, sum(values)), count: of }) }] };
  const average = sum(values) / values.length;
  const before = valuesIn(readings, addDays(from, -LAST_DAYS), addDays(from, -1), v);
  const change = before.length ? average - sum(before) / before.length : 0;
  const size = numShort({ ...v, unit: null }, Math.abs(change));
  return {
    ...none,
    text: [{ text: t('row.average', { v: numShort(v, average) }) }],
    // A change too small to be written is no change.
    change: size === numShort({ ...v, unit: null }, 0) ? null : { up: change > 0, text: size },
  };
}

/** Each day's value from `from` to `to` that counts, as the version in force measures it. */
function valuesIn(readings: readonly Reading[], from: Day, to: Day, v: MetricVersionRow): { day: Day; n: number }[] {
  const start = readings[0]?.day;
  if (!start || to < start) return [];
  return readings
    .slice(Math.max(0, daysFrom(start, from)), daysFrom(start, to) + 1)
    .flatMap((r) => (goalValue(r, v) === null ? [] : [{ day: r.day, n: goalValue(r, v)! }]));
}

/** "Good 3 days in 7": the best level, or, where neither way is better, everything above the lowest. */
function levelDays(def: MetricDef, day: Day, values: readonly { n: number }[], of: number): Piece[] {
  const levels = [...levelsOn(def, day)].sort((a, b) => a.score - b.score);
  const better = def.metric.better;
  const level = better === 'higher' ? levels.at(-1) : levels[0];
  if (!level) return [];
  const above = better !== 'higher' && better !== 'lower';
  const count = values.filter((x) => (above ? x.n > level.score : x.n === level.score)).length;
  return named(above ? 'row.aboveDays' : 'row.levelDays', level.name, { count, of });
}
