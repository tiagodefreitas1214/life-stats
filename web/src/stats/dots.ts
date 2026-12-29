// The dots of a Stats card (docs/specs/design/charts.md, "Yes or no in each range"), with no DOM: the same dots
// whatever the range, for a yes or no, for levels and for the days fully logged. A dot a day up to six months: seven in
// a line for a week, a calendar for a month, weeks across and days down beyond. Then twelve circles for a year, one a
// month, filled by its share of the days; and a dot a month, in rows by year, for all time over several years, larger
// and stronger with more days.
import { isArchived, judgedOf, today } from '../data';
import { addDays, daysFrom, weekdayOf } from '../metrics/calendar';
import { goalOn } from '../metrics/defs';
import { goalKind, judgedOver, type Judged } from '../metrics/goals';
import type { Day, MetricGoalRow } from '../model/types';
import { bucketsOf, dayValues, startIn, type Gran, type Shown } from '../stats';
import { daysInclusive, firstOfMonth, fmtDate, lastOfMonth, weekdayLetter, WEEKDAYS, weekStartOf } from '../util';
import { dotsOf, type Dot, type DotKind } from './calendar';
import { isYear, LIKE_A_MONTH, type RangeShown } from './range';
import { toneOf, type Step } from './tones';

export type DotLayout = 'week' | 'calendar' | 'weeks' | 'year' | 'years';

/** What one dot is in each of them. */
export const dotGran = (layout: DotLayout): Gran => (layout === 'year' || layout === 'years' ? 'month' : 'day');

export interface PlacedDot {
  /** 'today': not answered yet; 'coming': a day of this week, or a month, that isn't here yet; 'blank': a month with
      nothing that counts. */
  dot: DotKind | 'today' | 'coming' | 'blank';
  /** 0 to 1: how large, or how full a level, a slip or a month of a year is. */
  size: number;
  /** How strong, for a dot that is more than one day; null for a day, which has one tone. */
  tone: number | null;
  /** Its place, from 0. */
  column: number;
  row: number;
  /** The days it stands for, inside the range, and how many of them are a yes of those that count. */
  from: Day;
  to: Day;
  done: number;
  counted: number;
}

export interface DotDrawing {
  layout: DotLayout;
  columns: number;
  rows: number;
  dots: PlacedDot[];
  /** The words of its columns, over or under them: `short` for a narrow card. */
  across: { at: number; text: string; short: string }[];
  /** The words of its rows. */
  down: { at: number; text: string; short: string }[];
}

/**
 * Which drawing a range has. Two dates picked by hand follow the named range nearest to their length. All time is a dot
 * a month, but by the day in a log's first weeks: one dot for the whole of it would say nothing.
 */
export function layoutFor(shown: RangeShown): DotLayout {
  const { range, from, to } = shown;
  if (range === 'week') return 'week';
  if (range === 'month') return 'calendar';
  if (range === '3m' || range === '6m') return 'weeks';
  if (isYear(shown)) return 'year';
  if (weekStartOf(from) === weekStartOf(to)) return 'week';
  const days = daysInclusive(from, to);
  if (days <= LIKE_A_MONTH) return 'calendar';
  if (range === 'all') return 'years';
  if (days <= 200) return 'weeks';
  return from.slice(0, 4) === to.slice(0, 4) ? 'year' : 'years';
}

/** What each day of a range says: its own mark, and whether it is a yes, a no or nothing that counts. */
interface Marks {
  /** The first of its days: never before the metric began. */
  start: Day;
  marks: readonly Dot[];
  done: readonly (0 | 1 | null)[];
  /** Whether the goal is "none at all" on a day: a month that ends under it speaks of its slips. */
  slipsOn: (day: Day) => boolean;
  /** The goal of a whole month, where there is one judged by it: its days, and whether they are reached. */
  step: (from: Day, done: number) => Step | null;
  /** Still in use: this week shows today's place and the days to come. */
  waits: boolean;
}

const none = (from: Day) => ({ from, to: from, tone: null, done: 0, counted: 0, size: 0 });

/** A dot for each day of the range that says something, wherever its layout puts it. */
function byDay({ start, marks, done }: Marks, range: RangeShown, place: (day: Day) => [number, number]): PlacedDot[] {
  return marks.flatMap((m, i): PlacedDot[] => {
    const day = addDays(start, i);
    if (day > range.to || m.dot === 'none' || m.dot === 'paused' || m.dot === 'skipped') return [];
    const [column, row] = place(day);
    const counted = done[i] === null ? 0 : 1;
    return [{ ...none(day), dot: m.dot, size: m.size, column, row, done: done[i] ?? 0, counted }];
  });
}

/**
 * How many of the days of a month count, and how many of them are a yes. Under "none at all", as its last day has it, how
 * many are no slip, and how it is drawn: empty without one, and filled by the share of the days that have one.
 */
function monthOf({ start, done, marks, slipsOn }: Marks, from: Day, to: Day) {
  const [a, z] = [Math.max(0, daysFrom(start, from)), Math.max(0, daysFrom(start, to) + 1)];
  const values = done.slice(a, z).filter((v) => v !== null);
  const counted = values.length;
  if (!counted || !slipsOn(to)) return { counted, yes: values.filter((v) => v === 1).length, slipped: null };
  const slips = marks.slice(a, z).filter((m) => m.dot === 'slip').length;
  const slipped: Pick<PlacedDot, 'dot' | 'size'> = { dot: slips ? 'slip' : 'clean', size: slips / counted };
  return { counted, yes: counted - slips, slipped };
}

/** A dot for each month, in rows by year: larger the more of its days are done, and stronger, with a step at its goal. */
function byMonth(m: Marks, range: RangeShown, firstYear: number): PlacedDot[] {
  return bucketsOf(m.start, range.to, 'month').flatMap((b): PlacedDot[] => {
    const [from, to] = [b.days[0]!, b.days.at(-1)!];
    const { counted, yes, slipped } = monthOf(m, from, to);
    if (!counted) return [];
    const place = { column: monthIndex(from), row: yearOf(from) - firstYear, from, to, done: yes, counted };
    if (slipped) return [{ ...place, ...slipped, tone: 0 }];
    const whole = Number(lastOfMonth(from).slice(8));
    return [{ ...place, dot: yes ? 'full' : 'tiny', size: yes / whole, tone: toneOf(yes, whole, m.step(from, yes)) }];
  });
}

/**
 * The circles of a year: every month of it, filled by the share of its days that count which are a yes. One to come is
 * there and faint, and one with nothing that counts too: neither is a zero.
 */
function circlesOf(m: Marks, { first, last, from: begin, to: end }: RangeShown): PlacedDot[] {
  return bucketsOf(firstOfMonth(first), lastOfMonth(last), 'month').map(({ days }, column) => {
    const [one, whole] = [days[0]!, days.at(-1)!];
    // Only the days of the range: the first and the last month of two picked dates may be there in part.
    const from = one < begin && whole >= begin ? begin : one;
    const to = whole > end ? end : whole;
    const place = { column, row: 0, from, to, tone: 0 };
    if (from > end) return { ...place, to: whole, dot: 'coming', size: 0, done: 0, counted: 0 };
    const { counted, yes, slipped } = monthOf(m, from, to);
    if (!counted) return { ...place, dot: 'blank', size: 0, done: 0, counted: 0 };
    return { ...place, dot: 'level', size: yes / counted, ...slipped, done: yes, counted };
  });
}

/** The months of [first, last], each at the column `at` says, by name and by letter. */
const monthNames = (first: Day, last: Day, at: (monthStart: Day) => number): DotDrawing['across'] =>
  bucketsOf(first, last, 'month').map(({ days: [day] }) => ({
    at: at(day!),
    text: fmtDate(day!, { month: 'short' }),
    short: fmtDate(day!, { month: 'narrow' }),
  }));
const letters = () => WEEKDAYS.map((at) => ({ at, text: weekdayLetter(at), short: weekdayLetter(at) }));

function drawn(m: Marks, range: RangeShown): DotDrawing {
  const layout = layoutFor(range);
  // A named range keeps the place of the days to come, and of those before the log began.
  const { first, last } = range;
  const monday = weekStartOf(first);
  const weekOf = (day: Day) => Math.floor(daysFrom(monday, day) / 7);
  const weeks = weekOf(last) + 1;
  switch (layout) {
    case 'week': {
      const dots = byDay(m, range, (day) => [weekdayOf(day), 0]);
      const now = today();
      if (m.waits && last >= now) {
        if (m.marks[daysFrom(m.start, now)]?.dot === 'none')
          dots.push({ ...none(now), dot: 'today', column: weekdayOf(now), row: 0 });
        for (let d = addDays(now, 1); d <= last; d = addDays(d, 1))
          dots.push({ ...none(d), dot: 'coming', column: weekdayOf(d), row: 0 });
      }
      return { layout, columns: 7, rows: 1, dots, across: letters(), down: [] };
    }
    case 'calendar': {
      const dots = byDay(m, range, (day) => [weekdayOf(day), weekOf(day)]);
      return { layout, columns: 7, rows: weeks, dots, across: letters(), down: [] };
    }
    case 'weeks': {
      const dots = byDay(m, range, (day) => [weekOf(day), weekdayOf(day)]);
      // The name of a month that starts too close to the next one's gives way to it.
      const names = monthNames(first, last, weekOf);
      const across = names.filter((n, i) => i === names.length - 1 || (names[i + 1]!.at - n.at) / weeks >= 0.09);
      // Half the days are enough where there is no room for the seven.
      const down = letters().map((w) => ({ ...w, short: w.at % 2 ? '' : w.text }));
      return { layout, columns: weeks, rows: 7, dots, across, down };
    }
    case 'year': {
      const dots = circlesOf(m, range);
      const across = dots.map(({ column: at, from }) => ({ at, ...sameWord(letterOf(from)) }));
      return { layout, columns: dots.length, rows: 1, dots, across, down: [] };
    }
    case 'years': {
      const year = yearOf(first);
      const dots = byMonth(m, range, year);
      const rows = yearOf(last) - year + 1;
      const down = Array.from({ length: rows }, (_, at) => ({
        at,
        text: String(year + at),
        short: '’' + String(year + at).slice(2),
      }));
      return { layout, columns: 12, rows, dots, across: yearNames(first), down };
    }
  }
}

const yearOf = (day: Day): number => Number(day.slice(0, 4));
const monthIndex = (day: Day): number => Number(day.slice(5, 7)) - 1;
/** Twelve narrow columns, or circles: a letter each, on a laptop too. */
export const letterOf = (day: Day): string => fmtDate(day, { month: 'narrow' });
const sameWord = (text: string) => ({ text, short: text });
const yearNames = (day: Day) =>
  monthNames(yearOf(day) + '-01-01', yearOf(day) + '-12-31', monthIndex).map((m) => ({ ...m, text: m.short }));

/** The dots of a yes or no or of levels, or null with nothing to show yet. */
export function dotsFor(s: Shown, range: RangeShown): DotDrawing | null {
  const start = startIn(s.def, range.from, range.to);
  if (start === null) return null;
  const dv = dayValues(s, start, range.to);
  const waits = !isArchived(s.def);
  if (!dv.v.some((v) => v !== null) && !(waits && range.range === 'week')) return null;
  const marks = dotsOf(s, dv);
  const layout = layoutFor(range);
  const step = s.summary === 'yes' && layout === 'years' ? stepOf(s) : () => null;
  const slipsOn = (day: Day) => goalOn(s.def, day)?.direction === 'none';
  return drawn({ start, marks, done: dv.yes, slipsOn, step, waits }, range);
}

/**
 * The days fully logged, one by one as fullDaysIn gives them, from the first day of the range. Today isn't one that was
 * missed: there is still time for it, as the card's own count says.
 */
export function loggingDots(all: readonly (boolean | undefined)[], range: RangeShown): DotDrawing {
  const running = range.to === today() && all.at(-1) === false;
  const days = running ? [...all.slice(0, -1), undefined] : all;
  const marks = days.map((v): Dot => ({ dot: v ? 'full' : v === false ? 'tiny' : 'none', size: v ? 1 : 0 }));
  const done = days.map((v) => (v === undefined ? null : v ? 1 : 0));
  return drawn({ start: range.from, marks, done, slipsOn: () => false, step: () => null, waits: true }, range);
}

/**
 * A goal of days a month, on a dot that is a month: a count of the very days the dot counts. Whether it is reached, or
 * a limit passed, is what the app judged.
 */
function stepOf(s: Shown): Marks['step'] {
  const goals = s.def.goals.filter((g) => g.deleted_at === null);
  const isIts = (g: MetricGoalRow) => goalKind(g) === 'days' && judgedOver(g) === 'month';
  if (!goals.some(isIts)) return () => null;
  const judged = new Map<Day, Judged>();
  for (const r of judgedOf(s.def).results) {
    if (isIts(r.goal) && r.goal.direction === 'at_least') judged.set(r.start, r);
  }
  return (from, done) => {
    const r = judged.get(firstOfMonth(from));
    if (!r) return null;
    const line = r.goal.days_count!;
    const limit = r.goal.days_limit === 'at_most';
    const past = limit ? r.verdict === 'missed' || done > line : r.verdict === 'met' || done >= line;
    return { line, past };
  };
}
