// The dots of a Stats card (docs/specs/design.md, "Yes or no in each range"), with no DOM: the same dots whatever the
// range, for a yes or no, for levels and for the days fully logged. A dot a day up to six months: seven in a line for a
// week, a calendar for a month, weeks across and days down beyond. Then a dot a week, in columns by month, for a year;
// and a dot a month, in rows by year, for all time over several years, larger and stronger with more days.
import { isArchived, judgedOf, today } from '../data';
import { addDays, daysFrom, weekdayOf } from '../metrics/calendar';
import { goalOn } from '../metrics/defs';
import { goalKind, judgedOver, type Judged } from '../metrics/goals';
import type { Day } from '../model/types';
import { bucketsOf, dayValues, startIn, type Gran, type Shown } from '../stats';
import {
  daysInclusive,
  firstOfMonth,
  fmtDate,
  lastOfMonth,
  monthOf,
  weekdayLetter,
  WEEKDAYS,
  weekStartOf,
} from '../util';
import { dotsOf, type Dot, type DotKind } from './calendar';
import { isYear, LIKE_A_MONTH, type RangeShown } from './range';
import { toneOf, type Step } from './tones';

export type DotLayout = 'week' | 'calendar' | 'weeks' | 'months' | 'years';

/** What one dot is in each of them. */
export const dotGran = (layout: DotLayout): Gran =>
  layout === 'months' ? 'week' : layout === 'years' ? 'month' : 'day';

export interface PlacedDot {
  /** 'today': not answered yet; 'coming': a day of this week that isn't here yet. */
  dot: DotKind | 'today' | 'coming';
  /** 0 to 1: how large, or how full a level or a slip is. */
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
  if (isYear(shown)) return 'months';
  if (weekStartOf(from) === weekStartOf(to)) return 'week';
  const days = daysInclusive(from, to);
  if (days <= LIKE_A_MONTH) return 'calendar';
  if (range === 'all') return 'years';
  if (days <= 200) return 'weeks';
  return from.slice(0, 4) === to.slice(0, 4) ? 'months' : 'years';
}

/** What each day of a range says: its own mark, and whether it is a yes, a no or nothing that counts. */
interface Marks {
  /** The first of its days: never before the metric began. */
  start: Day;
  marks: readonly Dot[];
  done: readonly (0 | 1 | null)[];
  /** "None at all": what isn't done is a slip, so a week with one says so. */
  slips: boolean;
  /** The goal of a whole week or month, where there is one judged by it: its days, and whether they are reached. */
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

/** A dot for each week or month: larger the more of its days are done, and stronger, with a step at its goal. */
function byBucket(m: Marks, range: RangeShown, gran: Gran, placeOf: (day: Day) => [number, number]) {
  return bucketsOf(m.start, range.to, gran).flatMap((b): PlacedDot[] => {
    const [from, to] = [b.days[0]!, b.days.at(-1)!];
    const at = daysFrom(m.start, from);
    const values = m.done.slice(at, at + b.days.length).filter((v) => v !== null);
    if (!values.length) return [];
    const [column, row] = placeOf(from);
    const counted = values.length;
    const yes = values.filter((v) => v === 1).length;
    const place = { column, row, from, to, done: yes, counted };
    // "None at all" speaks as its days do: empty with no slip, and filled by the share of the days that have one.
    const slips = m.slips ? counted - yes : 0;
    if (m.slips) return [{ ...place, dot: slips ? 'slip' : 'clean', size: slips / counted, tone: 0 }];
    const whole = gran === 'week' ? 7 : Number(lastOfMonth(from).slice(8));
    return [{ ...place, dot: yes ? 'full' : 'tiny', size: yes / whole, tone: toneOf(yes, whole, m.step(from, yes)) }];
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
    case 'months': {
      // A week belongs to the month of its Thursday; one that the range cuts, to the month its days are in.
      const dots = byBucket(m, range, 'week', (from) => weekInMonth(from, first, last));
      const rows = 1 + Math.max(4, ...dots.map((d) => d.row));
      return { layout, columns: 12, rows, dots, across: yearNames(first), down: [] };
    }
    case 'years': {
      const year = yearOf(first);
      const dots = byBucket(m, range, 'month', (from) => [monthIndex(from), yearOf(from) - year]);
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
/** Twelve narrow columns: a letter each, on a laptop too. */
const yearNames = (day: Day) =>
  monthNames(yearOf(day) + '-01-01', yearOf(day) + '-12-31', monthIndex).map((m) => ({ ...m, text: m.short }));

/**
 * The column (month) and the row of the week that holds `day`, in a year. A week belongs to the month of its Thursday,
 * and its row is its place among that month's weeks. One the year cuts goes where its days inside are: the first days
 * of January that end December's week come before January's own, the last of December after its own.
 */
function weekInMonth(day: Day, first: Day, last: Day): [number, number] {
  const thursday = addDays(weekStartOf(day), 3);
  const rowOf = (thu: Day) => {
    const cut = monthOf(addDays(weekStartOf(first), 3)) < monthOf(first) && monthOf(thu) === monthOf(first);
    return Math.floor((Number(thu.slice(8)) - 1) / 7) + (cut ? 1 : 0);
  };
  if (monthOf(thursday) < monthOf(first)) return [monthIndex(first), 0];
  if (monthOf(thursday) > monthOf(last)) return [monthIndex(last), rowOf(addDays(thursday, -7)) + 1];
  return [monthIndex(thursday), rowOf(thursday)];
}

/** The dots of a yes or no or of levels, or null with nothing to show yet. */
export function dotsFor(s: Shown, range: RangeShown): DotDrawing | null {
  const start = startIn(s.def, range.from, range.to);
  if (start === null) return null;
  const dv = dayValues(s, start, range.to);
  const waits = !isArchived(s.def);
  if (!dv.v.some((v) => v !== null) && !(waits && range.range === 'week')) return null;
  const marks = dotsOf(s, dv);
  const done = marks.map((m, i) => (m.dot === 'clean' ? 1 : m.dot === 'slip' ? 0 : dv.yes[i]!));
  const layout = layoutFor(range);
  const step = s.summary === 'yes' ? stepOf(s, layout === 'months' ? 'week' : 'month') : () => null;
  const slips = goalOn(s.def, range.to)?.direction === 'none';
  return drawn({ start, marks, done, slips, step, waits }, range);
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
  return drawn({ start: range.from, marks, done, slips: false, step: () => null, waits: true }, range);
}

/**
 * A goal of days a week, on a dot that is a week, or of days a month on a month's: a count of the very days the dot
 * counts. Whether it is reached, or a limit passed, is what the app judged.
 */
function stepOf(s: Shown, unit: 'week' | 'month'): Marks['step'] {
  const goals = s.def.goals.filter((g) => g.deleted_at === null);
  if (!goals.some((g) => goalKind(g) === 'days' && judgedOver(g) === unit)) return () => null;
  const judged = new Map<Day, Judged>();
  for (const r of judgedOf(s.def).results) {
    if (goalKind(r.goal) === 'days' && judgedOver(r.goal) === unit && r.goal.direction === 'at_least')
      judged.set(r.start, r);
  }
  return (from, done) => {
    const r = judged.get(unit === 'week' ? weekStartOf(from) : firstOfMonth(from));
    if (!r) return null;
    const line = r.goal.days_count!;
    const limit = r.goal.days_limit === 'at_most';
    const past = limit ? r.verdict === 'missed' || done > line : r.verdict === 'met' || done >= line;
    return { line, past };
  };
}
