// A Stats card's pieces, with no DOM: the big number, the change against the period before, and the small drawing.
import { t } from '../i18n';
import {
  bucketValue,
  bucketsOf,
  dayValues,
  granFor,
  isAverage,
  startIn,
  statOf,
  type Bucket,
  type DayValues,
  type Gran,
  type Shown,
  type Stat,
} from '../stats';
import { daysInclusive, fmt, isHM, lastOfMonth, numText, plural } from '../util';
import { firstDay } from '../metrics/defs';
import { amountGran, amountsOf, grouped, type Amounts } from './amounts';
import {
  capsuleLineWords,
  capsulesTitle,
  soFarLineWords,
  turnSaid,
  valuesOver,
  wordsUnder,
  type AxisWord,
} from './amountWords';
import type { Day } from '../model/types';
import { dotsFor, layoutFor, letterOf, type DotDrawing } from './dots';
import { capsulesIn } from '../charts/capsulePlan';
import { isYear, THREE_MONTHS, type Previous, type RangeShown } from './range';

/** "12 of 31 days" → ["12", "of 31 days"], so the number can be set large. Times stay whole ("3 h 45 min"). */
export function splitMain(s: Shown, text: string): [string, string] {
  const m = !isHM(s.version) && text.match(/^(\S+)\s+(.+)$/);
  return m ? [m[1]!, m[2]!] : [text, ''];
}

/** "+1.5 h" against the period before. The arrow stays neutral: up isn't good for every metric. */
export interface Delta {
  text: string;
  icon: 'trending-up' | 'trending-down' | null;
  /** " vs same days last week" */
  against: string;
}

/** A difference in the card's own words: "1.5 h", "3 days", "0.4". */
function differenceText(s: Shown, d: number): string {
  if (s.summary === 'yes' || s.summary === 'level') return plural(Math.round(d), 'day');
  return s.version.unit ? numText(s.version, d) : fmt(d);
}

/** Null until the period before is one the metric was there for: 12 days against 3 would say nothing. */
export function deltaOf(s: Shown, stat: Stat, prev: Previous | null): Delta | null {
  if (!prev || stat.value === null || (firstDay(s.def) ?? prev.to) > prev.from) return null;
  const p = statOf(s, prev.from, prev.to);
  if (p.value === null) return null;
  // 6,514 is written whole, so its change is too: never "+943.22".
  const whole = Math.abs(stat.value) >= 1000;
  return changeOf(stat.value - p.value, (d) => differenceText(s, whole ? Math.round(d) : d), prev);
}

function changeOf(d: number, words: (d: number) => string, prev: Previous): Delta {
  const same = Math.abs(d) < 0.005;
  const text = same ? t('stats.noChange') : (d > 0 ? '+' : '−') + words(Math.abs(d));
  const icon = same ? null : d > 0 ? 'trending-up' : 'trending-down';
  return { text, icon, against: ' ' + t('stats.vs', { label: prev.label }) };
}

/** A number of days more or fewer, for the Logging card. */
export const daysChange = (d: number, prev: Previous): Delta => changeOf(d, (n) => plural(n, 'day'), prev);

/** What adds up, as its card draws it: the capsules, "So far", and the words round them. */
export interface AmountDrawing {
  amounts: Amounts;
  /** "Each day", and its line's own words: "limit 2 a day". */
  title: string;
  line: string;
  /** "goal 20 h", on the line of "So far". */
  soFar: string;
  /** "met on 18 Dec", beside "So far"; "3 left for 7 days". */
  turn: string;
  /** Over each capsule of a week, where they all fit; and under them. */
  over: string[] | null;
  under: AxisWord[];
}

/** Levels from 6 months on, as their card draws them: columns, and the words over and under them. */
export interface ColumnDrawing {
  amounts: Amounts;
  /** How many days each has, by month or longer, where the first level is "nothing". */
  over: string[] | null;
  under: AxisWord[];
  /** The days that fill the card's height: a week's 7, or null for as many as the tallest has. */
  most: number | null;
}

/** How wide a card's drawing is at least, in pixels: how many capsules it has room for comes from it. */
export type CardRoom = 'phone' | 'middle' | 'wide';
export const ROOM: Record<CardRoom, number> = { phone: 134, middle: 196, wide: 270 };
/** What the box round each of two charts takes from it. */
export const BOX = 26;
/** About how wide a letter of the small words is. */
const LETTER = 6.4;

/**
 * The small drawing at the foot of a card: a line for what is averaged, capsules for what adds up, dots for a yes or no
 * and circles for a year of it, and for levels circles up to three months and columns from there on.
 */
export type Spark =
  | {
      kind: 'line';
      values: (number | null)[];
      joined: boolean;
      gran: Gran;
      places: readonly Bucket[];
      year: YearLine | null;
    }
  | { kind: 'amounts'; drawing: AmountDrawing }
  | { kind: 'dots'; drawing: DotDrawing }
  | { kind: 'columns'; drawing: ColumnDrawing };

/** What a year adds to the line of an average, a week at a time: January to December, whatever has come of them. */
export interface YearLine {
  /** Where each week stands, 0 to 1. A month is a twelfth, so its letter and its average are in the middle of it. */
  at: number[];
  /** The lowest and the highest day of each week: the band round the line. */
  spread: ({ lo: number; hi: number } | null)[];
  letters: string[];
  /** Each month's average, '' with none, and whether one is as long as "72.4" or "3:45"; null on a phone, and for
      longer ones, which have no room in any card. */
  averages: { texts: string[]; long: boolean } | null;
}

/** The place of a day in a year whose months are all as wide. */
const inYear = (day: Day): number => {
  const [, month, date] = day.split('-').map(Number) as [number, number, number];
  return (month - 1 + (date - 0.5) / Number(lastOfMonth(day).slice(8))) / 12;
};

function yearLine(s: Shown, dv: DayValues, weeks: readonly Bucket[], range: RangeShown, room: CardRoom): YearLine {
  const months = bucketsOf(range.first, range.last, 'month');
  const means = months.map((b) => ({ value: b.days[0]! > range.to ? null : bucketValue(s, dv, b, 'month').v }));
  const texts = room === 'phone' ? null : valuesOver(s, means, 3.5);
  return {
    at: weeks.map(({ days }) => (inYear(days[0]!) + inYear(days.at(-1)!)) / 2),
    spread: weeks.map((b) => {
      const { lo, hi } = bucketValue(s, dv, b, 'week');
      return lo === null || hi === null ? null : { lo, hi };
    }),
    letters: months.map((b) => letterOf(b.days[0]!)),
    averages: texts && { texts, long: !valuesOver(s, means, 2.5) },
  };
}

export function amountDrawing(s: Shown, range: RangeShown, room: CardRoom): AmountDrawing | null {
  const gran = amountGran(range);
  const all = ROOM[room];
  const amounts = amountsOf(s, range, grouped(range, gran, capsulesIn(all)));
  if (!amounts) return null;
  // Two charts are too narrow to read side by side with another card on a phone: there the main chart has "So far".
  const both = amounts.soFar !== null && room !== 'phone';
  const drawn = both ? amounts : { ...amounts, soFar: null };
  const letters = (both ? all - BOX : all) / amounts.capsules.length / LETTER;
  return {
    amounts: drawn,
    title: capsulesTitle(amounts),
    line: capsuleLineWords(s, amounts, range.to),
    soFar: both ? soFarLineWords(s, amounts.soFar!) : '',
    turn: turnSaid(s, drawn, range.range === 'week'),
    over: amounts.capsules.length <= 7 && amounts.gran === 'day' ? valuesOver(s, amounts.capsules, letters) : null,
    under: wordsUnder(amounts, letters),
  };
}

/** What a column of levels is: a week for six months, a month beyond; null up to three months, where a day is a circle. */
export function columnGran(range: RangeShown): 'week' | 'month' | null {
  const layout = layoutFor(range);
  if (layout === 'week' || layout === 'calendar') return null;
  if (layout !== 'weeks') return 'month';
  const { from, to } = range;
  return range.range === '3m' || (range.range === 'custom' && daysInclusive(from, to) <= THREE_MONTHS) ? null : 'week';
}

function columnDrawing(s: Shown, range: RangeShown, start: Gran, room: CardRoom): ColumnDrawing | null {
  const all = ROOM[room];
  const amounts = amountsOf(s, range, grouped(range, start, capsulesIn(all)));
  if (!amounts?.parts) return null;
  const { gran, capsules, parts } = amounts;
  const letters = all / capsules.length / LETTER;
  const over = gran !== 'week' && parts.nothing !== null ? valuesOver(s, capsules, letters) : null;
  return {
    amounts,
    over: over && over.map((text) => (text === '0' ? '' : text)), // its dot says it
    under: wordsUnder(amounts, letters),
    most: gran === 'week' ? 7 : null,
  };
}

export function sparkOf(s: Shown, range: RangeShown, room: CardRoom = 'wide'): Spark | null {
  const columns = s.summary === 'level' ? columnGran(range) : null;
  if (columns) {
    const drawing = columnDrawing(s, range, columns, room);
    return drawing && { kind: 'columns', drawing };
  }
  if (s.summary === 'level' || s.summary === 'yes') {
    const drawing = dotsFor(s, range);
    return drawing && { kind: 'dots', drawing };
  }
  if (!isAverage(s)) {
    const drawing = amountDrawing(s, range, room);
    return drawing && { kind: 'amounts', drawing };
  }
  const { from, to } = range;
  const year = isYear(range);
  const gran = year ? 'week' : granFor(from, to);
  const start = startIn(s.def, from, to); // it starts where the metric does
  if (start === null) return null;
  const dv = dayValues(s, start, to);
  if (!dv.v.some((v) => v !== null)) return null;
  const places = bucketsOf(start, to, gran);
  const values = places.map((b) => bucketValue(s, dv, b, gran).v);
  // What keeps its last value (a weight) is one line, however far apart it is measured, as in the main chart.
  const joined = s.version.when_blank === 'last';
  return { kind: 'line', values, joined, gran, places, year: year ? yearLine(s, dv, places, range, room) : null };
}
