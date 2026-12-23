// What a change of goal does to how the past did (step 5.5), before saving: the goal as it is and as the edit would
// leave it, each judged over the same logged days (the metric's own log, never the store's kept judgements, which
// belong to the metric as stored), with the streak now, the best streak, the periods met and the Records rows that
// change. Levels put in another order for all days move the goals with them and score the days again, so they get
// the same preview. When the goal in force counts in another unit (days instead of weeks), its streak starts again.
// No DOM; nothing here is ever stored.
import { judgementsOf, type Judgements } from '../data';
import { t } from '../i18n';
import { firstDay, goalOn, type MetricDef } from '../metrics/defs';
import { inGoalUnit, judgedOver } from '../metrics/goals';
import { readDays, type MetricLog } from '../metrics/reading';
import { streaksOf } from '../metrics/streaks';
import type { Day, MetricGoalRow } from '../model/types';
import { metricRows, rangeOf, type RecordSource } from '../records/rows';
import { GOAL_COLUMNS } from '../repository/goals';
import { plural, type Counted, type WeekStart } from '../util';

/** How one goal did over the logged days. */
export interface GoalSide {
  /** What its results count: days, weeks, months, years, the times of "every N days", or a "none at all" goal's days. */
  unit: Counted;
  current: number;
  best: number;
  /** The periods met of those judged; null for "none at all", which counts slips. */
  met: number | null;
  judged: number | null;
}

export interface GoalPreview {
  before: GoalSide | null;
  after: GoalSide | null;
  /** The goal in force now counts in another unit than before: its streak starts again. */
  restarts: boolean;
  /** Records rows whose words differ, besides the streak the lines above already give. */
  records: { label: string; before: string; after: string }[];
}

/** A goal row's own fields and first day, to tell whether an edit changed any. */
const goalKey = (def: MetricDef) =>
  JSON.stringify(
    def.goals
      .filter((g) => g.deleted_at === null)
      .sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1))
      .map((g) => [g.valid_from, ...GOAL_COLUMNS.map((c) => g[c])]),
  );
const scoreKey = (def: MetricDef) => JSON.stringify(def.levels.map((l) => [l.id, l.score]));

/** True when the edit changes how a past day is judged: a goal row, or a level's score (its ranking). */
export function judgedAgain(before: MetricDef, after: MetricDef): boolean {
  return goalKey(before) !== goalKey(after) || scoreKey(before) !== scoreKey(after);
}

/** The unit a goal's results count in. */
const unitOf = (goal: MetricGoalRow): Counted =>
  goal.direction === 'none' ? 'day' : goal.every_days !== null ? 'time' : judgedOver(goal);

/** A metric's days from where they start to `now`, read with this definition, and its goal judged over them. */
function judged(def: MetricDef, log: MetricLog, now: Day, start: WeekStart) {
  let from = firstDay(def) ?? now;
  for (const day of log.keys()) if (day < from) from = day;
  const readings = readDays(def, from < now ? from : now, now, log, now);
  return { readings, judgements: judgementsOf(def, readings, now, start) };
}

function sideOf(def: MetricDef, judgements: Judgements, now: Day): GoalSide | null {
  const goal = goalOn(def, now);
  if (!goal) return null;
  const unit = unitOf(goal);
  if (goal.direction === 'none') {
    const slips = judgements.slips;
    return { unit, current: slips?.current?.count ?? 0, best: slips?.best?.count ?? 0, met: null, judged: null };
  }
  const results = inGoalUnit(def, judgements.results, now);
  const runs = streaksOf(results);
  const decided = results.filter((j) => j.verdict === 'met' || j.verdict === 'missed' || j.verdict === 'undecided');
  return {
    unit,
    current: runs.current?.count ?? 0,
    best: runs.best?.count ?? 0,
    met: decided.filter((j) => j.verdict === 'met').length,
    judged: decided.length,
  };
}

/** The labels of the Records rows that give a goal's streak: the lines of the preview say it already. */
const streakLabels = () =>
  new Set([
    ...(['day', 'week', 'month', 'year'] as const).map((u) => t('records.atGoal.' + u)),
    t('records.onTime'),
    t('records.streak'),
  ]);

let last: { key: string; log: MetricLog; now: Day; start: WeekStart; value: GoalPreview | null } | null = null;

/**
 * The goal as it is and as the edit leaves it, judged over the metric's log; null when nothing is logged, or when
 * the edit judges no day differently (a goal from today) and so changes none of the numbers. Worked out once per change of goals or scores: the editor asks on every render.
 */
export function goalPreview(
  before: MetricDef,
  after: MetricDef,
  log: MetricLog,
  now: Day,
  start: WeekStart,
): GoalPreview | null {
  if (!log.size || !judgedAgain(before, after)) return null;
  const key = [before.metric.id, goalKey(before), scoreKey(before), goalKey(after), scoreKey(after)].join('|');
  if (last && last.key === key && last.log === log && last.now === now && last.start === start) return last.value;
  const was = judged(before, log, now, start);
  const will = judged(after, log, now, start);
  const b = sideOf(before, was.judgements, now);
  const a = sideOf(after, will.judgements, now);
  const restarts = !!b && !!a && b.unit !== a.unit && unitChanges(after, now);
  const records = changedRecords(before, after, was, will, now);
  // A goal from today judges no past day differently: nothing to show. Nor does a first goal that has judged nothing
  // yet (its weeks all still open): "none → 0 weeks" would say nothing.
  const unjudged = !b && !!a && !a.current && !a.best && !a.judged && !records.length;
  const same = (JSON.stringify(b) === JSON.stringify(a) && !records.length && !restarts) || unjudged;
  const value: GoalPreview | null = same ? null : { before: b, after: a, restarts, records };
  last = { key, log, now, start, value };
  return value;
}

/** True when the goals in `def` count in more than one unit up to `now`: the newest unit's streak started then. */
function unitChanges(def: MetricDef, now: Day): boolean {
  const units = new Set(
    def.goals
      .filter((g) => g.deleted_at === null && g.valid_from <= now && (g.direction === 'none' || g.target !== null))
      .map(unitOf),
  );
  return units.size > 1;
}

type Judged = ReturnType<typeof judged>;

/** A Records source on readings already read, so neither side reads the store's (the stored metric's). */
function sourceOf(j: Judged): RecordSource {
  const at = new Map(j.readings.map((r) => [r.day, r]));
  return {
    readingsIn: (_, from, to) => j.readings.filter((r) => r.day >= from && r.day <= to),
    readingOn: (_, day) => at.get(day)!,
    judged: () => j.judgements,
  };
}

/** Every Records row of all time whose words differ between the two, except the goal's streak. */
function changedRecords(before: MetricDef, after: MetricDef, was: Judged, will: Judged, now: Day) {
  const start = [was.readings[0]?.day, will.readings[0]?.day].filter((d): d is Day => !!d).sort()[0] ?? now;
  const range = rangeOf('all', start, now);
  const words = (r: { value: string; when: string }) => [r.value, r.when].filter(Boolean).join(' · ');
  const old = new Map(metricRows(before, range, sourceOf(was)).map((r) => [r.label, words(r)]));
  const fresh = new Map(metricRows(after, range, sourceOf(will)).map((r) => [r.label, words(r)]));
  const skip = streakLabels();
  const none = t('history.none');
  const out: GoalPreview['records'] = [];
  for (const label of new Set([...old.keys(), ...fresh.keys()])) {
    if (skip.has(label)) continue;
    const b = old.get(label) ?? none,
      a = fresh.get(label) ?? none;
    if (b !== a) out.push({ label, before: b, after: a });
  }
  return out;
}

/** A side's numbers in words: "3 weeks", "40 of 52 weeks"; "none" without a goal. */
export function sideWords(side: GoalSide | null, what: 'current' | 'best' | 'met'): string {
  if (!side) return t('history.none');
  if (what === 'met') {
    return side.met === null
      ? t('history.none')
      : t('goalPreview.of', { met: side.met, of: plural(side.judged ?? 0, side.unit) });
  }
  return plural(side[what], side.unit);
}
