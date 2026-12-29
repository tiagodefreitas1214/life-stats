// Months at a glance, with no DOM (docs/specs/design/stats-patterns.md, "Months at a glance"): the twelve months of one
// calendar year, whatever range is picked above. A metric with a goal says how each month went, in the state its card
// has for that month; one without fills each cell like water, as high as its days were in the metric's own range.
import { dataStartDay, groupedDefs, readingsIn, today } from '../data';
import { t } from '../i18n';
import { goalOn, versionOn, type MetricDef } from '../metrics/defs';
import { goalKind, goalValue, judgedOver, meets } from '../metrics/goals';
import { nothingLoggedIn } from '../missing/days';
import type { Day, MetricGoalRow } from '../model/types';
import {
  askedPer,
  askedWhole,
  dayValues,
  goalSummary,
  isByWeek,
  rateOf,
  shownOf,
  startIn,
  statOf,
  statusWord,
  weekdaysText,
  type DayValues,
  type GoalSummary,
  type Shown,
  type Side,
  type Stat,
  type Status,
} from '../stats';
import { addDays, capital, fmt, isHM, lastOfMonth, monthName, numberFormat, plural } from '../util';
import { figureBeside, numBeside, readsMet, shortBeside, type Asked } from './apart';
import { goalSaid, headlineOf } from './headline';
import type { CardWords } from './label';
import { monthRange, shownRange } from './range';

/** The app's own numbers here, in this one place. */
export const MONTHS = {
  /** From this many days with nothing logged at all, a month is incomplete. */
  empty: 5,
  /** With fewer days logged than these, the water is flat: they have no shape. */
  wave: 3,
  /** The surface has one point for each of these days. */
  smooth: 3,
  /** How many days the share of a yes or no looks back over. */
  share: 7,
  /** Where a value that is kept, such as a weight, is at its lowest of the year: it is never next to nothing. */
  kept: 0.25,
  /** From here a number is shortened, for its cell. */
  long: 100_000,
} as const;

/** A month of the year shown: over, still running, or not there: before the first day of the log, or to come. */
export interface MonthHead {
  /** 'YYYY-MM' */
  key: string;
  first: Day;
  last: Day;
  state: 'before' | 'over' | 'running' | 'coming';
  /** Its days with nothing logged at all, but the ones skipped whole or with everything paused. */
  empty: number;
  incomplete: boolean;
}

export function monthsOf(year: number): MonthHead[] {
  const now = today();
  const start = dataStartDay();
  return Array.from({ length: 12 }, (_, i): MonthHead => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`;
    const [first, last] = [key + '-01', lastOfMonth(key + '-01')];
    const state = first > now ? 'coming' : start === null || last < start ? 'before' : last < now ? 'over' : 'running';
    const { nothing, quiet } = state === 'over' || state === 'running' ? nothingLoggedIn(first, last) : NOTHING;
    const empty = nothing - quiet;
    return { key, first, last, state, empty, incomplete: empty >= MONTHS.empty };
  });
}
const NOTHING = { nothing: 0, quiet: 0 };

/** The years there are days in: from the one the log starts in to this one. */
export function yearsShown(): { first: number; last: number } {
  const last = Number(today().slice(0, 4));
  const start = dataStartDay();
  return { first: start === null ? last : Math.min(last, Number(start.slice(0, 4))), last };
}

/** The day its second month starts, while the log has only one: a month alone has nothing to be seen against. */
export function secondMonth(): Day | null {
  const now = today();
  const start = dataStartDay() ?? now;
  return start.slice(0, 7) === now.slice(0, 7) ? addDays(lastOfMonth(now), 1) : null;
}

/** What the number of each cell of a row is, one for the whole year so its months compare. */
export type Figure = 'average' | 'day' | 'week' | 'month' | 'daysAWeek' | 'share' | 'slips' | 'asked' | 'times';

export function figureOf(s: Shown, goal: MetricGoalRow | null, end: Day): Figure {
  if (goal?.direction === 'none') return 'slips';
  // A goal that doesn't ask for every day: a share of all of them would call a month that did it all a poor one.
  if (goal && goal.every_days !== null) return 'times';
  if (goal && goal.weekdays !== null && isCounted(s)) return 'asked';
  if (s.summary === 'average') return 'average';
  if (s.summary === 'level') return 'share';
  // A goal by month asks for what the month comes to, so that is the number to compare with it.
  const adds = goal && goalKind(goal) !== 'average';
  if (adds && judgedOver(goal) === 'month') return 'month';
  const byWeek = isByWeek(s, end);
  if (s.summary === 'yes') return byWeek ? 'daysAWeek' : 'share';
  return byWeek ? 'week' : 'day';
}

/**
 * The figure of one month in its row. "6 of 13" and "2 times" are only true of a goal that asked so: a month under
 * another goal has its own, days done out of the ones asked if it has any.
 */
function figureThen(row: Figure, own: Figure, sameKind: boolean, how: GoalSummary | null): Figure {
  if (sameKind && !isOfDaysAsked(row) && !isOfDaysAsked(own)) return row;
  return isOfDaysAsked(row) && !isOfDaysAsked(own) && how?.days ? 'asked' : own;
}
const isOfDaysAsked = (f: Figure): boolean => f === 'asked' || f === 'times';

/** What the numbers of a row are, under its name: "h a week", "0 to 10", "Mon, Wed, Fri", "every 14 days". */
export function figureUnit(s: Shown, figure: Figure, goal: MetricGoalRow | null = null): string {
  const { version } = s;
  if (figure === 'asked') return weekdaysText(goal?.weekdays ?? 0);
  if (figure === 'times') return t('goal.everyDays', { count: goal?.every_days ?? 0 });
  if (figure === 'share') return t(s.summary === 'level' ? 'months.unit.levels' : 'months.unit.share');
  if (figure === 'slips') return t('months.unit.slips');
  if (figure === 'daysAWeek') return t('months.unit.daysAWeek');
  if (figure === 'average') {
    if (version.type === 'scale') return t('records.range', { lo: fmt(version.min ?? 0), hi: fmt(version.max ?? 0) });
    if (version.when_blank === 'last') return version.unit ?? t('months.unit.average');
    return version.unit ? t('months.unit.day', { unit: version.unit }) : t('months.unit.aDay');
  }
  if (figure === 'month' && s.summary === 'yes') return t('months.unit.daysAMonth');
  return t('months.unit.' + figure, { unit: version.unit || t('axis.times') });
}

/** How many of these days it was done on, each by its own goal; a paused day's value isn't one, as in "every N days". */
function timesIn(def: MetricDef, from: Day, to: Day): number {
  return readingsIn(def, from, to).filter((r) => {
    const [goal, ref] = [goalOn(def, r.day), versionOn(def, r.day)];
    const n = ref && goalValue(r, ref);
    return !r.paused && !!goal && n !== null && meets(goal, n);
  }).length;
}

/** The number of a month: what its card says of it, in the figure of its row. */
export function figureIn(stat: Stat, figure: Figure, goal: GoalSummary | null, times: () => number): number | null {
  const { value, counted, shown } = stat;
  if (figure === 'asked') return goal?.days?.met ?? null;
  if (figure === 'times') return value === null ? null : times();
  if (figure === 'slips') return goal?.reached ? goal.reached.asked - goal.reached.value : null;
  if (value === null) return null;
  if (figure === 'average' || figure === 'month') return value;
  if (shown.summary === 'total') return rateOf(value, counted, figure === 'week');
  return figure === 'daysAWeek' ? (value / counted) * 7 : value / counted;
}

/** "83%", as everywhere in the app, in Spanish too: a cell has no room for a space. */
const share = (n: number): string => Math.round(n * 100) + '%';

/** "1.23M": a cell has no room for more, unless that reads as the other result. Its label has the number itself. */
export function shortened(n: number, asked: Asked | null = null): string {
  const figures = [3, 4, 5, 6, 7, 8, 9].find((d) => !asked || readsMet(asked, Number(n.toPrecision(d))) === asked.met);
  return numberFormat('compact ' + (figures ?? 3), {
    notation: 'compact',
    maximumSignificantDigits: figures ?? 3,
  }).format(n);
}

/** What the number of a month is read against: the goal's own for a day, a week or that month (stats/apart.ts). */
function askedFigure(s: Shown, figure: Figure, how: GoalSummary | null, n: number): Asked | null {
  if (figure === 'average' || figure === 'day') return askedPer(s, how, 'day', n);
  if (figure === 'week' || figure === 'daysAWeek') return askedPer(s, how, 'week', n);
  return figure === 'month' ? askedWhole(s, how, n) : null;
}

function figureText(cell: Pick<MonthCell, 's' | 'figure' | 'asked'>, n: number, other: boolean, of: number | null) {
  const { s, figure, asked } = cell;
  if (figure === 'share') return share(n);
  if (figure === 'asked') return t('months.asked', { done: n, of });
  if (figure === 'times') return plural(n, 'time');
  if (figure === 'slips' || figure === 'daysAWeek' || (figure === 'month' && s.summary === 'yes'))
    return figureBeside(n, asked, 1);
  if (isHM(s.version)) return shortBeside(s.version, n, asked);
  const digits =
    Math.abs(n) >= MONTHS.long ? shortened(n, asked) : figureBeside(n, asked, figure === 'average' ? 2 : 1);
  // Measured in another unit then than at the end of the year: the row's words are not about it.
  return other && s.version.unit ? digits + ' ' + s.version.unit : digits;
}

export interface MonthCell {
  month: MonthHead;
  /** The metric as it was measured that month. */
  s: Shown;
  figure: Figure;
  /** Its number, and as it is written; null and '' with nothing logged. */
  n: number | null;
  /** What it is read against. */
  asked: Asked | null;
  text: string;
  /** The same for a phone, where it is shorter there: "6/13"; null where it isn't. */
  short: string | null;
  /** How its goal went; 'neutral' without one, or not judged. */
  status: Status;
  side: Side;
  /** How high the water is along the month, from 0 to 1; null for a row with a goal, and with nothing logged. */
  water: number[] | null;
  /** All of it in words, for a screen reader. */
  says: string;
}

export interface MonthRow {
  def: MetricDef;
  s: Shown;
  unit: string;
  /** One for each month of the year; null where there is nothing: before its first day, or to come. */
  cells: (MonthCell | null)[];
}

const lastDayOf = (year: number): Day => {
  const [end, now] = [`${year}-12-31`, today()];
  return end < now ? end : now;
};

/** The metrics of a year, in the user's order: the ones with a goal, and the ones without. */
export function metricsIn(year: number): { goals: MetricDef[]; others: MetricDef[] } {
  const end = lastDayOf(year);
  const all = groupedDefs()
    .flatMap((g) => g.metrics)
    .filter((def) => startIn(def, `${year}-01-01`, end) !== null && shownOf(def, end) !== null);
  return { goals: all.filter((d) => goalOn(d, end) !== null), others: all.filter((d) => goalOn(d, end) === null) };
}

/** One metric over the year: worked out when its row is about to be seen. */
export function monthRow(def: MetricDef, year: number, months: readonly MonthHead[]): MonthRow | null {
  const end = lastDayOf(year);
  const s = shownOf(def, end);
  if (!s) return null;
  const goal = goalOn(def, end);
  const figure = figureOf(s, goal, end);
  const cells = months.map((month): MonthCell | null => {
    if (month.state !== 'over' && month.state !== 'running') return null;
    const to = month.last < end ? month.last : end;
    const then = shownOf(def, to);
    if (!then || startIn(def, month.first, to) === null) return null;
    const stat = statOf(then, month.first, to, true);
    const how = stat.goal;
    // Measured another way then, its own figure: a yes or no of today was hours in March.
    const own = figureThen(figure, figureOf(then, goalOn(def, to), to), then.summary === s.summary, how);
    const judged = how !== null && how.status !== 'neutral' && how.status !== 'empty';
    const n = figureIn(stat, own, how, () => timesIn(def, month.first, to)) ?? (judged && own !== 'asked' ? 0 : null);
    const of = how?.days?.of ?? null;
    const asked = n === null ? null : askedFigure(then, own, how, n);
    const other = then.version.unit !== s.version.unit;
    const text = n === null ? '' : figureText({ s: then, figure: own, asked }, n, other, of);
    const short = own === 'asked' && n !== null ? n + '/' + of : null;
    const status: Status = judged ? how.status : n === null ? 'empty' : 'neutral';
    const side = how?.side ?? 'below';
    const at = { month, s: then, figure: own, n, asked, text, short, status, side };
    const cell: MonthCell = { ...at, water: null, says: '' };
    cell.says = saysOf(cell, stat);
    return cell;
  });
  if (!goal) fillWater(cells, year, end);
  return { def, s, unit: figureUnit(s, figure, goal), cells };
}

/** The number of a cell with its words, where it isn't the figure of the month itself. */
function detailsOf({ s, figure, n, asked, text }: MonthCell): string[] {
  const out: string[] = [];
  if (n !== null && figure === 'day') out.push(t('stat.perDay', { v: numBeside(s.version, n, asked) }));
  if (n !== null && figure === 'week') out.push(t('stat.perWeek', { v: numBeside(s.version, n, asked, 1) }));
  if (n !== null && figure === 'daysAWeek') out.push(t('months.daysAWeek', { v: text }));
  if (n !== null && figure === 'share') out.push(t('months.shareOfDays', { share: text }));
  // A yes or no has its days done already.
  if (n !== null && figure === 'times' && s.summary !== 'yes') out.push(text);
  return out;
}

const emptyOf = ({ month }: MonthCell): string[] =>
  month.incomplete ? [t('months.emptyDays', { count: month.empty })] : [];

/** "Focused study, November 2026: 27 h · 6.3 h per week on average · Goal met · 27 of 20 h…", for a screen reader. */
function saysOf(cell: MonthCell, stat: Stat): string {
  const { month, s, figure, status, side } = cell;
  // The slips of "none at all" are in its goal's words.
  const main = stat.value === null ? [t('stat.nothingLogged')] : figure === 'slips' ? [] : [stat.main];
  const parts = [...main, ...detailsOf(cell), ...emptyOf(cell)];
  if (status !== 'neutral' && status !== 'empty') parts.push(statusWord(status, false, side));
  if (stat.goal) parts.push(withWeeks(stat.goal));
  return t('months.says', { name: s.name, month: monthName(month.key), what: parts.join(' · ') });
}

/** What the label under the mouse says: the card's own words for that month, with what its goal asked of it. */
export function monthLabel(cell: MonthCell): CardWords {
  const { month, s } = cell;
  const range = shownRange(monthRange(month.first, today()), today(), dataStartDay() ?? today())!;
  const goal = goalSummary(s, range.from, range.to);
  const { figure, rest, sub } = headlineOf(s, range, null);
  // An average says the days it is of, levels how many there were of each, and "none at all" its slips.
  const more = s.summary !== 'total' && cell.n !== null && sub ? [capital(sub)] : [];
  return {
    title: s.name + ' · ' + capital(monthName(month.key)),
    value: { text: cell.n === null ? t('stat.nothingLogged') : rest ? figure + ' ' + rest : figure },
    lines: [...detailsOf(cell), ...more, ...emptyOf(cell)],
    goal: goal && goalSaid(s, { ...goal, text: withWeeks(goal) }, range.to),
  };
}

/** "20.5 of 20 h in 4 whole weeks": what a month asks of a goal by week, said with where it comes from. */
function withWeeks(goal: GoalSummary): string {
  const weeks = goal.total?.weeks ?? null;
  if (weeks === null || goal.open || goal.status === 'neutral') return goal.text;
  const words = t(goal.total!.limit ? 'months.inWeeksAtMost' : 'months.inWeeks', { count: weeks });
  return goal.brief + ' ' + words;
}

// ------------------------------------------------------------ water

/** Each stretch of days with its average, in order: three by three, and what is left with the last ones. */
function stretches(values: readonly (number | null)[]): number[] {
  const out: number[] = [];
  const n = Math.max(1, Math.floor(values.length / MONTHS.smooth));
  for (let k = 0; k < n; k++) {
    const some = values
      .slice(k * MONTHS.smooth, k === n - 1 ? undefined : (k + 1) * MONTHS.smooth)
      .filter((v) => v !== null);
    if (some.length) out.push(some.reduce((a, b) => a + b, 0) / some.length);
  }
  return out;
}

/** The share of the last seven days that were done, at each day with an answer. */
function shares(yes: readonly (0 | 1 | null)[]): (number | null)[] {
  return yes.map((v, i) => {
    if (v === null) return null;
    const some = yes.slice(Math.max(0, i + 1 - MONTHS.share), i + 1).filter((x) => x !== null);
    return some.reduce<number>((a, b) => a + b, 0) / some.length;
  });
}

const isCounted = (s: Shown): boolean => s.summary === 'yes' || s.summary === 'level';

/** From empty to full, in the metric's own range; what has no upper end is full at its highest of the year. */
function rangeOfWater(s: Shown, all: readonly number[]): (v: number) => number {
  const { type, min, max, when_blank } = s.version;
  const [lowest, highest] = [Math.min(...all), Math.max(...all)];
  const from =
    (lo: number, hi: number, at = 0) =>
    (v: number) =>
      hi > lo ? at + ((1 - at) * (Math.max(lo, Math.min(hi, v)) - lo)) / (hi - lo) : at ? (1 + at) / 2 : 0;
  if (isCounted(s)) return from(0, 1);
  if (type === 'scale') return from(min ?? 0, max ?? 1);
  if (when_blank === 'last') return from(lowest, highest, MONTHS.kept);
  return from(Math.min(0, lowest), max !== null && max > 0 ? max : highest);
}

/** Fills the cells of a row without a goal, all on one range: the year's, for each way it was measured. */
function fillWater(cells: readonly (MonthCell | null)[], year: number, end: Day) {
  const ways = new Map<string, { s: Shown; cells: MonthCell[] }>();
  for (const cell of cells) {
    if (!cell || cell.n === null) continue;
    const way = ways.get(cell.s.version.id) ?? { s: cell.s, cells: [] };
    way.cells.push(cell);
    ways.set(cell.s.version.id, way);
  }
  for (const { s, cells: filled } of ways.values()) {
    // From a few days before the year, so that January looks back over the last ones of December.
    const start = startIn(s.def, addDays(`${year}-01-01`, 1 - MONTHS.share), end)!;
    const dv = dayValues(s, start, end);
    const list: readonly (number | null)[] = isCounted(s) ? shares(dv.yes) : dv.v;
    const drawn = filled.map((cell) => {
      const values = daysOf(dv, list, cell.month);
      const logged = values.filter((v) => v !== null);
      const flat = logged.length < MONTHS.wave;
      const own = isCounted(s) ? cell.n! : logged.reduce((a, b) => a + b, 0) / Math.max(1, logged.length);
      return { cell, points: flat ? [own] : stretches(values) };
    });
    const place = rangeOfWater(
      s,
      drawn.flatMap((d) => d.points),
    );
    for (const { cell, points } of drawn) cell.water = points.map(place);
  }
}

/** What the days of a month have, up to today. */
function daysOf<T>(dv: DayValues, list: readonly T[], { first, last }: MonthHead): T[] {
  const from = dv.days.findIndex((d) => d >= first);
  if (from < 0) return [];
  const to = dv.days.findIndex((d) => d > last);
  return list.slice(from, to < 0 ? undefined : to);
}
