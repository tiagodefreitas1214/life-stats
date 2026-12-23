// The line under each Log card: how the open day's week stands, the unsaved draft counted, judged by goals.ts with
// the goal in force (the week's last day, or today for this week). Weeks start on the weekStart setting. A streak
// and "every N days" run from before the week: they read the store's kept judgements, or, with a draft, judge the
// kept readings again with the draft's day in them, so no card reads five years on its own. The creator's preview
// draws the same line from a log of its own (logSource), for a metric the store doesn't hold yet.
import { judgedOf, judgementsOf, metricLog, readingsIn, readingsOf, today, weekStart, type Judgements } from '../data';
import { t } from '../i18n';
import { daysFrom, periodOf } from '../metrics/calendar';
import { firstDay, goalOn, noneLevelOn, versionOn, type MetricDef } from '../metrics/defs';
import { goalKind, goalValue, inGoalUnit, judgeEveryDays, judgeGoal, type Judged } from '../metrics/goals';
import { readDays, type DayLog, type Reading } from '../metrics/reading';
import { judgeSlips } from '../metrics/slips';
import type { Day, MetricGoalRow, MetricVersionRow } from '../model/types';
import type { MeterInput } from '../components/meter';
import type { Answer } from '../repository/types';
import { goalText, shownOf } from '../stats';
import { numText, plural, shortDate, type WeekStart } from '../util';

/** Where a week line reads a metric's days: the store's (the Log), or a log of its own (a preview). */
export interface WeekSource {
  now: Day;
  weekStart: WeekStart;
  /** What was logged for the metric, by day. */
  log(def: MetricDef): ReadonlyMap<Day, DayLog>;
  /** Its readings from `from` to `to`, one per day. */
  days(def: MetricDef, from: Day, to: Day): Reading[];
  /** Every reading from where its data starts to today, one per day. */
  all(def: MetricDef): readonly Reading[];
  /** Its goal judged over `all`. */
  judged(def: MetricDef): Judgements;
}

/** The store's days: the kept readings and judgements, so no card reads five years on its own. */
export const storeSource = (): WeekSource => ({
  now: today(),
  weekStart: weekStart(),
  log: (def) => metricLog(def.metric.id),
  days: (def, from, to) => readingsIn(def, from, to, false),
  all: readingsOf,
  judged: judgedOf,
});

/** The days of one metric's own log (empty for a metric not saved yet), read once. */
export function logSource(log: ReadonlyMap<Day, DayLog>, now: Day, start: WeekStart): WeekSource {
  let all: Reading[] | null = null;
  let judged: Judgements | null = null;
  const source: WeekSource = {
    now,
    weekStart: start,
    log: () => log,
    days: (def, from, to) => readDays(def, from, to, log, now),
    all(def) {
      if (!all) {
        let from = firstDay(def) ?? now;
        for (const day of log.keys()) if (day < from) from = day;
        all = readDays(def, from < now ? from : now, now, log, now);
      }
      return all;
    },
    judged: (def) => (judged ??= judgementsOf(def, source.all(def), now, start)),
  };
  return source;
}

export interface WeekLine {
  text: string;
  /** What the goal bar draws; null without a goal it can draw. */
  meter: MeterInput | null;
}

/** An amount as the metric writes it: "3.5 h", "3 h 45 min", "2". */
const amountText = (v: MetricVersionRow, n: number): string => numText(v, n);

/** What the day's log reads as with the draft's answer in it. */
function withAnswer(def: MetricDef, day: Day, held: DayLog | undefined, answer: Answer): DayLog {
  const version = versionOn(def, day);
  if (answer === null || !version) return { skipped: held?.skipped };
  const value = 'level' in answer ? { value: null, level_id: answer.level, version_id: version.id } : null;
  return {
    skipped: held?.skipped,
    value: value ?? { value: (answer as { value: number }).value, level_id: null, version_id: version.id },
  };
}

/** The metric's log with the draft's answer on `day`. */
function logWith(src: WeekSource, def: MetricDef, day: Day, draft: Answer) {
  const log = new Map(src.log(def));
  log.set(day, withAnswer(def, day, log.get(day), draft));
  return log;
}

/** The week of `day`, read with the draft (undefined: not touched). */
function weekReadings(src: WeekSource, def: MetricDef, day: Day, draft: Answer | undefined) {
  const { start, end } = periodOf(day, 'week', src.weekStart);
  const now = src.now;
  const readings =
    draft === undefined ? src.days(def, start, end) : readDays(def, start, end, logWith(src, def, day, draft), now);
  return { start, end, now, readings };
}

/**
 * Every reading from where the data starts to today, with the draft's day read again with its answer: what a
 * streak and "every N days" are judged on while a card has a draft.
 */
function allWith(src: WeekSource, def: MetricDef, day: Day, draft: Answer): readonly Reading[] {
  const now = src.now;
  const kept = src.all(def);
  const log = logWith(src, def, day, draft);
  const first = kept[0]?.day;
  const i = first === undefined ? -1 : daysFrom(first, day);
  if (first === undefined || kept[i]?.day !== day) {
    // A day before the start (or after today): read from it, as a save there would move the start.
    const from = first === undefined || day < first ? day : first;
    return readDays(def, from, now, log, now);
  }
  const copy = kept.slice();
  copy[i] = readDays(def, day, day, log, now)[0]!;
  return copy;
}

/** A goal bar: done against the goal, the ideal as the second tick; coloured once the week is decided. */
function bar(value: number, goal: MetricGoalRow, need: number, period: Judged | undefined): MeterInput {
  const lower = goal.direction === 'at_most' || goal.days_limit === 'at_most';
  const verdict = period?.verdict;
  const status = verdict === 'met' ? (period?.ideal ? 'good' : 'ok') : verdict === 'missed' ? 'low' : 'neutral';
  return { value, goal: need, ideal: goal.ideal, lower, status };
}

/** The words of a goal's target: "goal 7 h or more", "goal 7 to 9 h". */
function goalWords(v: MetricVersionRow, g: MetricGoalRow): string {
  const n = (x: number) => amountText(v, x);
  if (g.direction === 'between') return t('log.goalBetween', { low: n(g.target!), high: n(g.target_high!) });
  return t(g.direction === 'at_most' ? 'log.goalAtMost' : 'log.goalAtLeast', { v: n(g.target!) });
}

/** The line under a card for `day`, with the draft's answer for it (undefined when not touched). */
export function weekLine(
  def: MetricDef,
  day: Day,
  draft: Answer | undefined,
  src: WeekSource = storeSource(),
): WeekLine {
  const { start, end, now, readings } = weekReadings(src, def, day, draft);
  const judgeDay = end < now ? end : now;
  const goal = goalOn(def, judgeDay);
  const version = versionOn(def, judgeDay);
  if (!version) return { text: '', meter: null };
  const week = (text: string) => t('log.thisWeek', { text });
  const counted = readings.filter((r) => r.counts && r.value !== null && r.day <= now);
  if (!goal) return { text: week(withoutGoal(def, version, counted)), meter: null };
  const kind = goalKind(goal);
  if (kind === 'none') {
    const slips = draft === undefined ? src.judged(def).slips : judgeSlips(def, allWith(src, def, day, draft), now);
    const thisWeek = slips?.slips.filter((d) => d >= start && d <= end).length ?? 0;
    const streak = slips?.current?.count ?? 0;
    return {
      text: week(t('log.slips', { count: thisWeek }) + ' · ' + t('log.streak', { text: plural(streak, 'day') })),
      meter: null,
    };
  }
  if (goal.every_days !== null) {
    const results =
      draft === undefined ? src.judged(def).results : judgeEveryDays(def, allWith(src, def, day, draft), now);
    const last = results.filter((j) => j.goal.every_days !== null).at(-1);
    return { text: week(everyDaysText(last)), meter: null };
  }
  // Only this week's results in the unit of its goal: a change from "every 3 days" to "2 L a day" on Wednesday
  // leaves no time of the old goal among the days counted.
  const thisWeek = judgeGoal(def, readings, now, src.weekStart).filter((j) => j.start >= start && j.end <= end);
  const judged = inGoalUnit(def, thisWeek, judgeDay);
  const ideal = goal.ideal !== null ? ' · ' + t('log.ideal', { v: idealText(version, goal, kind) }) : '';
  if (kind === 'days') {
    const period = judged.find((j) => j.start === start);
    const done = period?.value ?? 0;
    const need = goal.days_count!;
    // "2 of 3 days" for a floor; a ceiling reads "1 day · goal at most 1 day".
    const text =
      week(
        goal.days_limit === 'at_most'
          ? plural(done, 'day') + ' · ' + t('log.goalAtMost', { v: plural(need, 'day') })
          : t('stat.ofDays', { done, count: need }),
      ) + ideal;
    return { text, meter: bar(done, goal, need, period) };
  }
  if (kind === 'total') {
    const period = judged.find((j) => j.start === start);
    const total = period?.value ?? 0;
    const text = week(amountText(version, total) + ' · ' + goalWords(version, goal)) + ideal;
    return { text, meter: bar(total, goal, goal.target!, period) };
  }
  if (kind === 'average') {
    const values = counted.map((r) => goalValue(r, version)).filter((n): n is number => n !== null);
    const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    const avgText = avg === null ? t('log.nothingYet') : t('stat.average', { v: amountText(version, avg) });
    return { text: week(avgText + ' · ' + goalWords(version, goal)) + ideal, meter: null };
  }
  // A daily goal: the days of this week on goal, of those it asked for so far. A yes/no's goal is the yes itself,
  // so it needs no words ("goal 1 or more" would say nothing).
  const days = judged.filter((j) => j.verdict === 'met' || j.verdict === 'missed');
  if (!days.length && judgeDay === now && firstDay(def) === now) {
    // Its first day, still open: "0 of 0 days" would say nothing, so it says that it starts today, and its goal.
    const shown = shownOf(def, now);
    return { text: t('log.startsToday') + (shown ? ' · ' + goalText(shown, goal, version, now) : ''), meter: null };
  }
  const met = days.filter((j) => j.verdict === 'met').length;
  // No day of the week decided yet (its first day still open): nothing to count, rather than "0 of 0 days".
  const done = days.length ? t('stat.ofDays', { done: met, count: days.length }) : t('log.notJudged');
  const text = week(version.type === 'bool' ? done : done + ' · ' + goalWords(version, goal)) + ideal;
  return { text, meter: null };
}

/** The ideal as the goal counts it: a number of days, or an amount. */
const idealText = (v: MetricVersionRow, g: MetricGoalRow, kind: string) =>
  kind === 'days' ? plural(g.ideal!, 'day') : amountText(v, g.ideal!);

/** Without a goal: yes days, days above the "none" level, a total, or an average. */
function withoutGoal(def: MetricDef, v: MetricVersionRow, counted: readonly Reading[]): string {
  if (v.type === 'bool') return plural(counted.filter((r) => r.value === 1).length, 'day');
  if (v.type === 'level') {
    return plural(
      counted.filter((r) => r.level && r.level.score > (noneLevelOn(def, r.day)?.score ?? -Infinity)).length,
      'day',
    );
  }
  const values = counted.filter((r) => r.version?.type === v.type).map((r) => r.value!);
  if (!values.length) return t(v.type === 'scale' ? 'log.noRatings' : 'log.nothingYet');
  const total = values.reduce((a, b) => a + b, 0);
  if (v.type === 'number' && def.metric.summary === 'total') return amountText(v, total);
  return t('stat.average', { v: amountText(v, total / values.length) });
}

/** "Next one by 24 Dec", "late since 28 Nov", or "not done yet". */
function everyDaysText(last: Judged | undefined): string {
  if (!last) return t('log.notYet');
  if (last.verdict === 'open') return t('log.dueBy', { date: shortDate(last.end) });
  if (last.verdict === 'met') return t('log.doneOn', { date: shortDate(last.end) });
  return t('log.lateSince', { date: shortDate(last.end) });
}
